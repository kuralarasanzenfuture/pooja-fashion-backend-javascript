import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeAttendance.repository.js';
import * as logRepo from '../employeeAttendanceLogs/employeeAttendanceLog.repository.js';
import { toAttendanceDTO, toAttendanceListDTO } from './employeeAttendance.mapper.js';
import { toAttendanceLogDTO } from '../employeeAttendanceLogs/employeeAttendanceLog.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  ATTENDANCE_DEFAULT_TIMEZONE,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyEmployeeInCompany,
  verifyBranchInCompany,
  verifyShiftInCompany,
  resolveEmployeeShiftForDate,
  combineDateAndTimeInZone,
  computeAttendanceMetrics,
  getLocalDateAndMinutes,
  nextDateOnly,
  parseTimeToMinutes,
  formatDateOnly,
  toNumber,
  toIsoString,
  formatTimeShort,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const enumerateDateRange = (fromDate, toDate) => {
  const dates = [];
  let cursor = String(fromDate).slice(0, 10);
  const end = String(toDate).slice(0, 10);
  while (cursor && cursor <= end && dates.length < 32) {
    dates.push(cursor);
    if (cursor === end) break;
    cursor = nextDateOnly(cursor);
  }
  if (dates.length > 31) {
    throw new BadRequestError('Date range cannot exceed 31 days in a single manual entry request');
  }
  return dates;
};

const resolveCheckInOutTimestamps = ({
  attendanceDate,
  firstCheckInInput,
  lastCheckOutInput,
  checkInTimeInput,
  checkOutTimeInput,
  shift,
}) => {
  const rawIn = firstCheckInInput !== undefined ? firstCheckInInput : checkInTimeInput;
  const rawOut = lastCheckOutInput !== undefined ? lastCheckOutInput : checkOutTimeInput;

  const firstCheckIn = rawIn ? combineDateAndTimeInZone(attendanceDate, rawIn) : null;
  let lastCheckOut = rawOut ? combineDateAndTimeInZone(attendanceDate, rawOut) : null;

  // Support overnight shifts when time-only check_out_time wraps past midnight
  const isTimeOnlyOut =
    typeof rawOut === 'string' && /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.test(rawOut.trim());
  if (firstCheckIn && lastCheckOut && isTimeOnlyOut && shift) {
    const startMin = parseTimeToMinutes(shift.start_time);
    const endMin = parseTimeToMinutes(shift.end_time);
    const isOvernightShift = startMin !== null && endMin !== null && endMin <= startMin;
    if (isOvernightShift && new Date(lastCheckOut).getTime() < new Date(firstCheckIn).getTime()) {
      lastCheckOut = combineDateAndTimeInZone(nextDateOnly(attendanceDate), rawOut);
    }
  }

  if (firstCheckIn && lastCheckOut) {
    if (new Date(lastCheckOut).getTime() < new Date(firstCheckIn).getTime()) {
      throw new BadRequestError('last_check_out cannot be earlier than first_check_in');
    }
  }

  return { firstCheckIn, lastCheckOut };
};

const resolveBranchForAttendance = async (client, companyId, employeeId, requestedBranchId) => {
  if (requestedBranchId) {
    await verifyBranchInCompany(client, requestedBranchId, companyId);
    return Number(requestedBranchId);
  }
  const activeBranchId = await repo.resolvePrimaryOrActiveBranchForEmployee(
    companyId,
    employeeId,
    client
  );
  if (activeBranchId) return activeBranchId;

  const shiftBranchRes = await client.query(
    `
      SELECT branch_id
      FROM employee_shift_assignments
      WHERE company_id = $1
        AND employee_id = $2
        AND assignment_status = 'active'
        AND branch_id IS NOT NULL
      ORDER BY effective_from DESC, id DESC
      LIMIT 1
    `,
    [companyId, employeeId]
  );
  if (shiftBranchRes.rows[0]?.branch_id) {
    return Number(shiftBranchRes.rows[0].branch_id);
  }

  const singleBranchRes = await client.query(
    `
      SELECT id
      FROM branches
      WHERE company_id = $1
        AND COALESCE(is_active, TRUE) = TRUE
      ORDER BY id ASC
      LIMIT 2
    `,
    [companyId]
  );
  if (singleBranchRes.rowCount === 1) {
    return Number(singleBranchRes.rows[0].id);
  }

  throw new BadRequestError(
    `Branch ID is required because employee #${employeeId} has no active branch assignment`
  );
};

const syncManualPunchLogsForAttendance = async ({
  client,
  companyId,
  branchId,
  employeeId,
  attendanceDate,
  attendanceStatus,
  firstCheckIn,
  lastCheckOut,
  remarks,
  userId,
  checkInDeviceName = 'Attendance Sheet',
  checkOutDeviceName = 'Attendance Sheet',
}) => {
  const cleanDate = formatDateOnly(attendanceDate);
  if (!cleanDate) return;

  const isNonWorking = ['absent', 'leave', 'holiday', 'week_off'].includes(attendanceStatus || '');

  for (const { event, ts, deviceName } of [
    { event: 'check_in', ts: isNonWorking ? null : firstCheckIn, deviceName: checkInDeviceName },
    { event: 'check_out', ts: isNonWorking ? null : lastCheckOut, deviceName: checkOutDeviceName },
  ]) {
    const extId = `att-sheet-${cleanDate}-${employeeId}-${event}`;

    const existingSyncedRes = await client.query(
      `
        SELECT id
        FROM employee_attendance_logs
        WHERE company_id = $1
          AND attendance_source = 'manual'
          AND external_event_id = $2
        LIMIT 1
      `,
      [companyId, extId]
    );

    if (!ts) {
      if (existingSyncedRes.rowCount > 0) {
        await client.query(
          `DELETE FROM employee_attendance_logs WHERE id = $1 AND company_id = $2`,
          [existingSyncedRes.rows[0].id, companyId]
        );
      }
      continue;
    }

    if (existingSyncedRes.rowCount > 0) {
      await client.query(
        `
          UPDATE employee_attendance_logs
          SET branch_id = $1,
              event_time = $2,
              remarks = COALESCE($3, remarks)
          WHERE id = $4 AND company_id = $5
        `,
        [branchId, ts, remarks ?? null, existingSyncedRes.rows[0].id, companyId]
      );
      continue;
    }

    // Do not duplicate if biometric/quick-punch already logged this event on the same IST date
    const existingAnyRes = await client.query(
      `
        SELECT id
        FROM employee_attendance_logs
        WHERE company_id = $1
          AND employee_id = $2
          AND attendance_event = $3
          AND (event_time AT TIME ZONE $4)::date = $5::date
        LIMIT 1
      `,
      [companyId, employeeId, event, ATTENDANCE_DEFAULT_TIMEZONE, cleanDate]
    );

    if (existingAnyRes.rowCount === 0) {
      await client.query(
        `
          INSERT INTO employee_attendance_logs (
            company_id,
            branch_id,
            employee_id,
            attendance_event,
            event_time,
            attendance_source,
            device_name,
            external_event_id,
            remarks,
            recorded_by
          )
          VALUES ($1, $2, $3, $4, $5, 'manual', $6, $7, $8, $9)
        `,
        [
          companyId,
          branchId,
          employeeId,
          event,
          ts,
          deviceName,
          extId,
          remarks ?? null,
          userId ?? null,
        ]
      );
    }
  }
};

const prepareAndPersistAttendance = async (client, data, companyId, userId, options = {}) => {
  const employee = await verifyEmployeeInCompany(client, data.employee_id, companyId);
  const resolvedCompanyId = Number(employee.company_id);

  const branchId = await resolveBranchForAttendance(
    client,
    resolvedCompanyId,
    employee.id,
    data.branch_id
  );

  let shift = null;
  let shiftId = data.shift_id ?? null;
  if (shiftId !== null && shiftId !== undefined) {
    shift = await verifyShiftInCompany(client, shiftId, resolvedCompanyId);
    shiftId = Number(shift.id);
  } else {
    shift = await resolveEmployeeShiftForDate(
      client,
      resolvedCompanyId,
      employee.id,
      data.attendance_date,
      branchId
    );
    shiftId = shift ? Number(shift.id) : null;
  }

  const { firstCheckIn, lastCheckOut } = resolveCheckInOutTimestamps({
    attendanceDate: data.attendance_date,
    firstCheckInInput: data.first_check_in,
    lastCheckOutInput: data.last_check_out,
    checkInTimeInput: data.check_in_time,
    checkOutTimeInput: data.check_out_time,
    shift,
  });

  const computed = computeAttendanceMetrics({
    attendanceDate: data.attendance_date,
    firstCheckIn,
    lastCheckOut,
    shift,
    attendanceStatus: data.attendance_status ?? null,
    deductBreak: data.deduct_break ?? true,
    timeZone: ATTENDANCE_DEFAULT_TIMEZONE,
  });

  const payload = {
    company_id: resolvedCompanyId,
    branch_id: branchId,
    employee_id: Number(employee.id),
    attendance_date: data.attendance_date,
    shift_id: shiftId,
    attendance_status: data.attendance_status ?? computed.attendance_status,
    first_check_in: firstCheckIn,
    last_check_out: lastCheckOut,
    total_work_minutes:
      data.total_work_minutes !== undefined
        ? Number(data.total_work_minutes)
        : computed.total_work_minutes,
    overtime_minutes:
      data.overtime_minutes !== undefined
        ? Number(data.overtime_minutes)
        : computed.overtime_minutes,
    late_minutes:
      data.late_minutes !== undefined ? Number(data.late_minutes) : computed.late_minutes,
    early_departure_minutes:
      data.early_departure_minutes !== undefined
        ? Number(data.early_departure_minutes)
        : computed.early_departure_minutes,
    remarks: data.remarks ?? null,
    marked_by: userId ?? null,
  };

  const shouldUpsert = options.upsert ?? data.upsert ?? false;
  if (!shouldUpsert) {
    const existing = await repo.findAttendanceByEmployeeAndDate(
      resolvedCompanyId,
      employee.id,
      data.attendance_date,
      client
    );
    if (existing) {
      throw new ConflictError(
        `Attendance for employee ${employee.employee_code} on ${data.attendance_date} already exists`
      );
    }
    const inserted = await repo.createAttendance(payload, client);
    await syncManualPunchLogsForAttendance({
      client,
      companyId: resolvedCompanyId,
      branchId,
      employeeId: Number(employee.id),
      attendanceDate: data.attendance_date,
      attendanceStatus: payload.attendance_status,
      firstCheckIn: payload.first_check_in,
      lastCheckOut: payload.last_check_out,
      remarks: payload.remarks,
      userId,
    });
    return { row: inserted, action: 'CREATE' };
  }

  const upserted = await repo.upsertAttendance(payload, client);
  await syncManualPunchLogsForAttendance({
    client,
    companyId: resolvedCompanyId,
    branchId,
    employeeId: Number(employee.id),
    attendanceDate: data.attendance_date,
    attendanceStatus: payload.attendance_status,
    firstCheckIn: payload.first_check_in,
    lastCheckOut: payload.last_check_out,
    remarks: payload.remarks,
    userId,
  });
  return { row: upserted, action: 'UPSERT' };
};

export const getAttendance = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findAttendance({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    attendance: toAttendanceListDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllAttendance = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await repo.findAllAttendance({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toAttendanceListDTO(rows);
};

export const getAttendanceStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return repo.getAttendanceStats(effectiveCompanyId, query);
};

export const getDailyAttendanceSummary = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const attendanceDate =
    query.attendance_date || getLocalDateAndMinutes(new Date(), ATTENDANCE_DEFAULT_TIMEZONE).date;

  const filter = {
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
    ...(query.branch_id ? { branch_id: query.branch_id } : {}),
    attendance_date: attendanceDate,
  };

  const [stats, rows] = await Promise.all([
    repo.getAttendanceStats(effectiveCompanyId, filter),
    repo.findAllAttendance(filter),
  ]);

  return {
    attendance_date: attendanceDate,
    summary: stats,
    records: toAttendanceListDTO(rows),
  };
};

export const getDailyAttendanceQueues = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const attendanceDate =
    formatDateOnly(query.attendance_date) ||
    getLocalDateAndMinutes(new Date(), ATTENDANCE_DEFAULT_TIMEZONE).date;

  const rows = await repo.findDailyQueueRows(effectiveCompanyId, {
    attendance_date: attendanceDate,
    branch_id: query.branch_id ? Number(query.branch_id) : undefined,
    department_id: query.department_id ? Number(query.department_id) : undefined,
    search: query.search,
    timeZone: ATTENDANCE_DEFAULT_TIMEZONE,
  });

  const nonWorkingStatuses = new Set(['absent', 'leave', 'holiday', 'week_off']);
  const items = rows.map((row) => {
    const firstCheckInIso = toIsoString(row.first_check_in);
    const lastCheckOutIso = toIsoString(row.last_check_out);
    const inLocal = firstCheckInIso
      ? getLocalDateAndMinutes(firstCheckInIso, ATTENDANCE_DEFAULT_TIMEZONE)
      : null;
    const outLocal = lastCheckOutIso
      ? getLocalDateAndMinutes(lastCheckOutIso, ATTENDANCE_DEFAULT_TIMEZONE)
      : null;

    return {
      id:
        row.attendance_id !== null && row.attendance_id !== undefined
          ? toNumber(row.attendance_id)
          : null,
      attendance_id:
        row.attendance_id !== null && row.attendance_id !== undefined
          ? toNumber(row.attendance_id)
          : null,
      company_id: toNumber(row.company_id),
      employee_id: toNumber(row.employee_id),
      employee_code: row.employee_code,
      employee_name: row.employee_name || row.employee_code,
      employment_status: row.employment_status,
      profile_image_url: row.profile_image_url ?? null,
      department_id:
        row.department_id !== null && row.department_id !== undefined
          ? toNumber(row.department_id)
          : null,
      department_code: row.department_code ?? null,
      department_name: row.department_name ?? null,
      designation_id:
        row.designation_id !== null && row.designation_id !== undefined
          ? toNumber(row.designation_id)
          : null,
      designation_code: row.designation_code ?? null,
      designation_name: row.designation_name ?? null,
      branch_id:
        row.resolved_branch_id !== null && row.resolved_branch_id !== undefined
          ? toNumber(row.resolved_branch_id)
          : null,
      branch_code: row.resolved_branch_code ?? null,
      branch_name: row.resolved_branch_name ?? null,
      shift_id:
        row.resolved_shift_id !== null && row.resolved_shift_id !== undefined
          ? toNumber(row.resolved_shift_id)
          : null,
      shift_code: row.resolved_shift_code ?? null,
      shift_name: row.resolved_shift_name ?? null,
      shift_start_time: formatTimeShort(row.resolved_shift_start_time),
      shift_end_time: formatTimeShort(row.resolved_shift_end_time),
      shift_grace_minutes: Number(row.resolved_shift_grace_minutes ?? 0),
      attendance_date: formatDateOnly(row.attendance_date) || attendanceDate,
      attendance_status: row.attendance_status ?? null,
      first_check_in: firstCheckInIso,
      last_check_out: lastCheckOutIso,
      check_in_time: inLocal ? inLocal.hhmm : null,
      check_out_time: outLocal ? outLocal.hhmm : null,
      total_work_minutes: Number(row.total_work_minutes ?? 0),
      overtime_minutes: Number(row.overtime_minutes ?? 0),
      late_minutes: Number(row.late_minutes ?? 0),
      early_departure_minutes: Number(row.early_departure_minutes ?? 0),
      remarks: row.remarks ?? null,
      check_in_source: row.check_in_source ?? null,
      check_out_source: row.check_out_source ?? null,
      log_count: Number(row.log_count ?? 0),
    };
  });

  const not_checked_in = [];
  const not_checked_out = [];
  const checked_out = [];
  const non_working = [];

  for (const item of items) {
    if (nonWorkingStatuses.has(item.attendance_status || '')) {
      non_working.push(item);
    } else if (!item.first_check_in) {
      not_checked_in.push(item);
    } else if (!item.last_check_out) {
      not_checked_out.push(item);
    } else {
      checked_out.push(item);
    }
  }

  return {
    attendance_date: attendanceDate,
    counts: {
      total_employees: items.length,
      not_checked_in_count: not_checked_in.length,
      not_checked_out_count: not_checked_out.length,
      checked_out_count: checked_out.length,
      non_working_count: non_working.length,
    },
    not_checked_in,
    not_checked_out,
    checked_out,
    non_working,
    all: items,
  };
};

export const manualCheckInAttendance = async (data, userOrId = null, requestContext = null) => {
  if (data.attendance_source && String(data.attendance_source).trim().toLowerCase() !== 'manual') {
    throw new BadRequestError('attendance_source must be manual only');
  }

  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);
    const attendanceDate = formatDateOnly(data.attendance_date);

    const existing = await repo.findAttendanceByEmployeeAndDate(
      companyId,
      employee.id,
      attendanceDate,
      client
    );
    if (existing?.first_check_in) {
      throw new ConflictError(`${employee.employee_code} already checked in on ${attendanceDate}`);
    }

    const branchId = await resolveBranchForAttendance(
      client,
      companyId,
      employee.id,
      data.branch_id ?? existing?.branch_id ?? null
    );

    let shift = null;
    let shiftId = data.shift_id ?? existing?.shift_id ?? null;
    if (shiftId !== null && shiftId !== undefined) {
      shift = await verifyShiftInCompany(client, shiftId, companyId);
      shiftId = Number(shift.id);
    } else {
      shift = await resolveEmployeeShiftForDate(
        client,
        companyId,
        employee.id,
        attendanceDate,
        branchId
      );
      shiftId = shift ? Number(shift.id) : null;
    }

    const resolvedCheckInHm =
      data.check_in_time || getLocalDateAndMinutes(new Date(), ATTENDANCE_DEFAULT_TIMEZONE).hhmm;
    const firstCheckIn = combineDateAndTimeInZone(attendanceDate, resolvedCheckInHm);
    const lastCheckOut = existing?.last_check_out ?? null;

    const computed = computeAttendanceMetrics({
      attendanceDate,
      firstCheckIn,
      lastCheckOut,
      shift,
      attendanceStatus: null,
      deductBreak: data.deduct_break ?? true,
      timeZone: ATTENDANCE_DEFAULT_TIMEZONE,
    });

    const remarksVal = data.remarks !== undefined ? data.remarks : (existing?.remarks ?? null);
    const upserted = await repo.upsertAttendance(
      {
        company_id: companyId,
        branch_id: branchId,
        employee_id: Number(employee.id),
        attendance_date: attendanceDate,
        shift_id: shiftId,
        attendance_status: computed.attendance_status,
        first_check_in: firstCheckIn,
        last_check_out: lastCheckOut,
        total_work_minutes: computed.total_work_minutes,
        overtime_minutes: computed.overtime_minutes,
        late_minutes: computed.late_minutes,
        early_departure_minutes: computed.early_departure_minutes,
        remarks: remarksVal,
        marked_by: userId ?? null,
      },
      client
    );

    await syncManualPunchLogsForAttendance({
      client,
      companyId,
      branchId,
      employeeId: Number(employee.id),
      attendanceDate,
      attendanceStatus: computed.attendance_status,
      firstCheckIn,
      lastCheckOut,
      remarks: remarksVal,
      userId,
      checkInDeviceName: 'Manual Daily Check-In',
    });

    const fullRow = await repo.findAttendanceById(upserted.id, client);
    const extId = `att-sheet-${attendanceDate}-${Number(employee.id)}-check_in`;
    const logRow = await logRepo.findAttendanceLogByExternalEvent(
      companyId,
      'manual',
      extId,
      client
    );

    await recordAuditLog({
      client,
      companyId,
      userId,
      module: 'EMPLOYEE_ATTENDANCE',
      action: 'MANUAL_CHECK_IN',
      entityName: 'employee_attendance',
      entityId: fullRow.id,
      newValues: { ...fullRow, attendance_source: 'manual' },
      requestContext,
    });

    await client.query('COMMIT');
    return {
      ...toAttendanceDTO(fullRow),
      attendance_source: 'manual',
      log: logRow ? toAttendanceLogDTO(logRow) : null,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const manualCheckOutAttendance = async (data, userOrId = null, requestContext = null) => {
  if (data.attendance_source && String(data.attendance_source).trim().toLowerCase() !== 'manual') {
    throw new BadRequestError('attendance_source must be manual only');
  }

  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);
    const attendanceDate = formatDateOnly(data.attendance_date);

    const existing = await repo.findAttendanceByEmployeeAndDate(
      companyId,
      employee.id,
      attendanceDate,
      client
    );
    const logBounds = await logRepo.findDailyCheckInOutBounds(
      companyId,
      employee.id,
      attendanceDate,
      ATTENDANCE_DEFAULT_TIMEZONE,
      client
    );

    const firstCheckIn = existing?.first_check_in || logBounds?.first_check_in || null;
    if (!firstCheckIn) {
      throw new BadRequestError(
        `${employee.employee_code} has not checked in yet on ${attendanceDate}`
      );
    }
    if (existing?.last_check_out) {
      throw new ConflictError(
        `${employee.employee_code} has already checked out on ${attendanceDate}`
      );
    }

    const branchId = await resolveBranchForAttendance(
      client,
      companyId,
      employee.id,
      data.branch_id ?? existing?.branch_id ?? null
    );

    let shift = null;
    let shiftId = data.shift_id !== undefined ? data.shift_id : (existing?.shift_id ?? null);
    if (shiftId !== null && shiftId !== undefined) {
      shift = await verifyShiftInCompany(client, shiftId, companyId);
      shiftId = Number(shift.id);
    } else {
      shift = await resolveEmployeeShiftForDate(
        client,
        companyId,
        employee.id,
        attendanceDate,
        branchId
      );
      shiftId = shift ? Number(shift.id) : null;
    }

    const resolvedCheckOutHm =
      data.check_out_time || getLocalDateAndMinutes(new Date(), ATTENDANCE_DEFAULT_TIMEZONE).hhmm;

    const { firstCheckIn: resolvedIn, lastCheckOut: resolvedOut } = resolveCheckInOutTimestamps({
      attendanceDate,
      firstCheckInInput: firstCheckIn,
      lastCheckOutInput: undefined,
      checkInTimeInput: undefined,
      checkOutTimeInput: resolvedCheckOutHm,
      shift,
    });

    const preserveStatus = existing?.attendance_status === 'half_day' ? 'half_day' : null;
    const computed = computeAttendanceMetrics({
      attendanceDate,
      firstCheckIn: resolvedIn,
      lastCheckOut: resolvedOut,
      shift,
      attendanceStatus: preserveStatus,
      deductBreak: data.deduct_break ?? true,
      timeZone: ATTENDANCE_DEFAULT_TIMEZONE,
    });

    const remarksVal = data.remarks !== undefined ? data.remarks : (existing?.remarks ?? null);
    const upserted = await repo.upsertAttendance(
      {
        company_id: companyId,
        branch_id: branchId,
        employee_id: Number(employee.id),
        attendance_date: attendanceDate,
        shift_id: shiftId,
        attendance_status: computed.attendance_status,
        first_check_in: resolvedIn,
        last_check_out: resolvedOut,
        total_work_minutes: computed.total_work_minutes,
        overtime_minutes: computed.overtime_minutes,
        late_minutes: computed.late_minutes,
        early_departure_minutes: computed.early_departure_minutes,
        remarks: remarksVal,
        marked_by: userId ?? null,
      },
      client
    );

    await syncManualPunchLogsForAttendance({
      client,
      companyId,
      branchId,
      employeeId: Number(employee.id),
      attendanceDate,
      attendanceStatus: computed.attendance_status,
      firstCheckIn: resolvedIn,
      lastCheckOut: resolvedOut,
      remarks: remarksVal,
      userId,
      checkOutDeviceName: 'Manual Daily Check-Out',
    });

    const fullRow = await repo.findAttendanceById(upserted.id, client);
    const extId = `att-sheet-${attendanceDate}-${Number(employee.id)}-check_out`;
    const logRow = await logRepo.findAttendanceLogByExternalEvent(
      companyId,
      'manual',
      extId,
      client
    );

    await recordAuditLog({
      client,
      companyId,
      userId,
      module: 'EMPLOYEE_ATTENDANCE',
      action: 'MANUAL_CHECK_OUT',
      entityName: 'employee_attendance',
      entityId: fullRow.id,
      oldValues: existing || null,
      newValues: { ...fullRow, attendance_source: 'manual' },
      requestContext,
    });

    await client.query('COMMIT');
    return {
      ...toAttendanceDTO(fullRow),
      attendance_source: 'manual',
      log: logRow ? toAttendanceLogDTO(logRow) : null,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getAttendanceByEmployee = async (employeeId, query = {}, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const rows = await repo.findAttendanceByEmployeeId(employee.company_id, employee.id, query, pool);
  return toAttendanceListDTO(rows);
};

export const getAttendanceById = async (id, user = null) => {
  const row = await repo.findAttendanceById(id);
  if (!row) throw new NotFoundError(`Attendance record with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toAttendanceDTO(row);
};

export const createAttendance = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);

    const { row, action } = await prepareAndPersistAttendance(client, data, companyId, userId);

    const fullRow = await repo.findAttendanceById(row.id, client);
    await recordAuditLog({
      client,
      companyId,
      userId,
      module: 'EMPLOYEE_ATTENDANCE',
      action,
      entityName: 'employee_attendance',
      entityId: fullRow.id,
      newValues: fullRow,
      requestContext,
    });

    await client.query('COMMIT');
    return toAttendanceDTO(fullRow);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError('Attendance record already exists for this employee and date');
    }
    throw error;
  } finally {
    client.release();
  }
};

export const bulkMarkAttendance = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const saved = [];
    for (const item of data.records) {
      const employee = await verifyEmployeeInCompany(client, item.employee_id, requestedCompanyId);
      assertTenantAccess(user, employee.company_id);
      const companyId = Number(employee.company_id);

      const { row } = await prepareAndPersistAttendance(client, item, companyId, userId, {
        upsert: data.upsert ?? true,
      });
      const fullRow = await repo.findAttendanceById(row.id, client);
      saved.push(fullRow);
    }

    if (saved.length > 0) {
      await recordAuditLog({
        client,
        companyId: Number(saved[0].company_id),
        userId,
        module: 'EMPLOYEE_ATTENDANCE',
        action: 'BULK_UPSERT',
        entityName: 'employee_attendance',
        entityId: saved[0].id,
        newValues: { count: saved.length, ids: saved.map((r) => Number(r.id)) },
        requestContext,
      });
    }

    await client.query('COMMIT');
    return toAttendanceListDTO(saved);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError('Duplicate attendance record found for employee and date');
    }
    throw error;
  } finally {
    client.release();
  }
};

export const markManualLeaveOrHoliday = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const dates = data.attendance_date
      ? [data.attendance_date]
      : enumerateDateRange(data.from_date, data.to_date);

    let targetEmployees = [];
    if (data.employee_id) {
      const emp = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
      assertTenantAccess(user, emp.company_id);
      targetEmployees = [{ employee_id: Number(emp.id), company_id: Number(emp.company_id) }];
    } else if (data.employee_ids && data.employee_ids.length > 0) {
      for (const empId of data.employee_ids) {
        const emp = await verifyEmployeeInCompany(client, empId, requestedCompanyId);
        assertTenantAccess(user, emp.company_id);
        targetEmployees.push({ employee_id: Number(emp.id), company_id: Number(emp.company_id) });
      }
    } else if (data.branch_id) {
      const branch = await verifyBranchInCompany(client, data.branch_id, requestedCompanyId);
      assertTenantAccess(user, branch.company_id);
      const empRes = await client.query(
        `
          SELECT DISTINCT eba.employee_id
          FROM employee_branch_assignments eba
          JOIN employees e ON e.company_id = eba.company_id AND e.id = eba.employee_id
          WHERE eba.company_id = $1
            AND eba.branch_id = $2
            AND eba.assignment_status = 'active'
            AND e.employment_status = 'active'
          ORDER BY eba.employee_id ASC
        `,
        [branch.company_id, branch.id]
      );
      targetEmployees = empRes.rows.map((r) => ({
        employee_id: Number(r.employee_id),
        company_id: Number(branch.company_id),
      }));
      if (targetEmployees.length === 0) {
        throw new BadRequestError(
          `No active employees are currently assigned to branch #${branch.id}`
        );
      }
    }

    const saved = [];
    for (const target of targetEmployees) {
      for (const attendanceDate of dates) {
        const { row } = await prepareAndPersistAttendance(
          client,
          {
            employee_id: target.employee_id,
            branch_id: data.branch_id ?? null,
            attendance_date: attendanceDate,
            attendance_status: data.attendance_status,
            first_check_in: null,
            last_check_out: null,
            total_work_minutes: 0,
            overtime_minutes: 0,
            late_minutes: 0,
            early_departure_minutes: 0,
            remarks: data.remarks ?? null,
          },
          target.company_id,
          userId,
          { upsert: true }
        );
        const fullRow = await repo.findAttendanceById(row.id, client);
        saved.push(fullRow);
      }
    }

    if (saved.length > 0) {
      await recordAuditLog({
        client,
        companyId: Number(saved[0].company_id),
        userId,
        module: 'EMPLOYEE_ATTENDANCE',
        action: 'MANUAL_ENTRY',
        entityName: 'employee_attendance',
        entityId: saved[0].id,
        newValues: {
          attendance_status: data.attendance_status,
          dates,
          count: saved.length,
        },
        requestContext,
      });
    }

    await client.query('COMMIT');
    return toAttendanceListDTO(saved);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const updateAttendance = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findAttendanceById(id, client);
    if (!existing) throw new NotFoundError(`Attendance record with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const companyId = Number(existing.company_id);
    const attendanceDate = formatDateOnly(existing.attendance_date);

    const branchId =
      data.branch_id !== undefined ? Number(data.branch_id) : Number(existing.branch_id);
    if (data.branch_id !== undefined) {
      await verifyBranchInCompany(client, branchId, companyId);
    }

    let shiftId = data.shift_id !== undefined ? data.shift_id : existing.shift_id;
    let shift = null;
    if (shiftId !== null && shiftId !== undefined) {
      shift = await verifyShiftInCompany(client, shiftId, companyId);
      shiftId = Number(shift.id);
    }

    const hasCheckInField = data.first_check_in !== undefined || data.check_in_time !== undefined;
    const hasCheckOutField = data.last_check_out !== undefined || data.check_out_time !== undefined;

    const { firstCheckIn: resolvedIn, lastCheckOut: resolvedOut } = resolveCheckInOutTimestamps({
      attendanceDate,
      firstCheckInInput: hasCheckInField ? data.first_check_in : existing.first_check_in,
      lastCheckOutInput: hasCheckOutField ? data.last_check_out : existing.last_check_out,
      checkInTimeInput: hasCheckInField ? data.check_in_time : undefined,
      checkOutTimeInput: hasCheckOutField ? data.check_out_time : undefined,
      shift,
    });

    const shouldRecalc = data.recalculate !== false;
    const computed = shouldRecalc
      ? computeAttendanceMetrics({
          attendanceDate,
          firstCheckIn: resolvedIn,
          lastCheckOut: resolvedOut,
          shift,
          attendanceStatus: data.attendance_status ?? null,
          deductBreak: data.deduct_break ?? true,
          timeZone: ATTENDANCE_DEFAULT_TIMEZONE,
        })
      : null;

    const updates = {
      branch_id: branchId,
      shift_id: shiftId,
      first_check_in: resolvedIn,
      last_check_out: resolvedOut,
      attendance_status:
        data.attendance_status ??
        (shouldRecalc && (hasCheckInField || hasCheckOutField || data.shift_id !== undefined)
          ? computed.attendance_status
          : existing.attendance_status),
      total_work_minutes:
        data.total_work_minutes !== undefined
          ? Number(data.total_work_minutes)
          : computed
            ? computed.total_work_minutes
            : Number(existing.total_work_minutes),
      overtime_minutes:
        data.overtime_minutes !== undefined
          ? Number(data.overtime_minutes)
          : computed
            ? computed.overtime_minutes
            : Number(existing.overtime_minutes),
      late_minutes:
        data.late_minutes !== undefined
          ? Number(data.late_minutes)
          : computed
            ? computed.late_minutes
            : Number(existing.late_minutes),
      early_departure_minutes:
        data.early_departure_minutes !== undefined
          ? Number(data.early_departure_minutes)
          : computed
            ? computed.early_departure_minutes
            : Number(existing.early_departure_minutes),
      marked_by: userId ?? existing.marked_by,
    };

    if (data.remarks !== undefined) {
      updates.remarks = data.remarks;
    }

    await repo.updateAttendance(id, companyId, updates, client);
    const updatedRow = await repo.findAttendanceById(id, client);

    await syncManualPunchLogsForAttendance({
      client,
      companyId,
      branchId,
      employeeId: Number(existing.employee_id),
      attendanceDate,
      attendanceStatus: updates.attendance_status,
      firstCheckIn: resolvedIn,
      lastCheckOut: resolvedOut,
      remarks: data.remarks !== undefined ? data.remarks : existing.remarks,
      userId,
    });

    await recordAuditLog({
      client,
      companyId,
      userId,
      module: 'EMPLOYEE_ATTENDANCE',
      action: 'UPDATE',
      entityName: 'employee_attendance',
      entityId: updatedRow.id,
      oldValues: existing,
      newValues: updatedRow,
      requestContext,
    });

    await client.query('COMMIT');
    return toAttendanceDTO(updatedRow);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const deleteAttendance = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findAttendanceById(id, client);
    if (!existing) throw new NotFoundError(`Attendance record with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    await repo.deleteAttendance(id, existing.company_id, client);

    const existingDateStr = formatDateOnly(existing.attendance_date);
    if (existingDateStr) {
      await client.query(
        `
          DELETE FROM employee_attendance_logs
          WHERE company_id = $1
            AND employee_id = $2
            AND attendance_source = 'manual'
            AND external_event_id LIKE $3
        `,
        [
          Number(existing.company_id),
          Number(existing.employee_id),
          `att-sheet-${existingDateStr}-${Number(existing.employee_id)}-%`,
        ]
      );
    }

    await recordAuditLog({
      client,
      companyId: Number(existing.company_id),
      userId,
      module: 'EMPLOYEE_ATTENDANCE',
      action: 'DELETE',
      entityName: 'employee_attendance',
      entityId: Number(id),
      oldValues: existing,
      requestContext,
    });

    await client.query('COMMIT');
    return { deleted: true, id: Number(id) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
