import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeAttendanceLog.repository.js';
import * as attendanceRepo from '../employeeAttendance/employeeAttendance.repository.js';
import { toAttendanceLogDTO, toAttendanceLogsDTO } from './employeeAttendanceLog.mapper.js';
import { toAttendanceDTO } from '../employeeAttendance/employeeAttendance.mapper.js';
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
  parseFlexibleTimestamp,
  getLocalDateAndMinutes,
  computeAttendanceMetrics,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const syncDailyAttendanceFromLogs = async ({
  client,
  companyId,
  employeeId,
  branchId,
  attendanceDate,
  userId,
  deductBreak = true,
}) => {
  const bounds = await repo.findDailyCheckInOutBounds(
    companyId,
    employeeId,
    attendanceDate,
    ATTENDANCE_DEFAULT_TIMEZONE,
    client
  );

  const existingAttendance = await attendanceRepo.findAttendanceByEmployeeAndDate(
    companyId,
    employeeId,
    attendanceDate,
    client
  );

  let firstCheckIn = bounds?.first_check_in ?? null;
  let lastCheckOut = bounds?.last_check_out ?? null;

  if (firstCheckIn && lastCheckOut) {
    if (new Date(lastCheckOut).getTime() < new Date(firstCheckIn).getTime()) {
      throw new BadRequestError(
        `Check-out time on ${attendanceDate} cannot be earlier than first check-in time`
      );
    }
  }

  let shift = null;
  let shiftId = existingAttendance?.shift_id ?? null;
  if (shiftId !== null && shiftId !== undefined) {
    shift = await verifyShiftInCompany(client, shiftId, companyId);
    shiftId = Number(shift.id);
  } else {
    shift = await resolveEmployeeShiftForDate(
      client,
      companyId,
      employeeId,
      attendanceDate,
      branchId
    );
    shiftId = shift ? Number(shift.id) : null;
  }

  const preserveStatus =
    existingAttendance?.attendance_status === 'half_day' ? 'half_day' : null;

  const computed = computeAttendanceMetrics({
    attendanceDate,
    firstCheckIn,
    lastCheckOut,
    shift,
    attendanceStatus: preserveStatus,
    deductBreak,
    timeZone: ATTENDANCE_DEFAULT_TIMEZONE,
  });

  const upserted = await attendanceRepo.upsertAttendance(
    {
      company_id: companyId,
      branch_id: existingAttendance?.branch_id ? Number(existingAttendance.branch_id) : branchId,
      employee_id: employeeId,
      attendance_date: attendanceDate,
      shift_id: shiftId,
      attendance_status: computed.attendance_status,
      first_check_in: firstCheckIn,
      last_check_out: lastCheckOut,
      total_work_minutes: computed.total_work_minutes,
      overtime_minutes: computed.overtime_minutes,
      late_minutes: computed.late_minutes,
      early_departure_minutes: computed.early_departure_minutes,
      remarks: existingAttendance?.remarks ?? null,
      marked_by: userId ?? null,
    },
    client
  );

  return attendanceRepo.findAttendanceById(upserted.id, client);
};

const insertSinglePunchInsideTx = async (client, data, companyId, userId, options = {}) => {
  const employee = await verifyEmployeeInCompany(client, data.employee_id, companyId);
  const resolvedCompanyId = Number(employee.company_id);

  let branchId;
  if (data.branch_id) {
    await verifyBranchInCompany(client, data.branch_id, resolvedCompanyId);
    branchId = Number(data.branch_id);
  } else {
    branchId = await attendanceRepo.resolvePrimaryOrActiveBranchForEmployee(
      resolvedCompanyId,
      employee.id,
      client
    );
    if (!branchId) {
      throw new BadRequestError(
        `Branch ID is required because employee #${employee.id} has no active branch assignment`
      );
    }
  }

  const source = data.attendance_source || 'manual';
  if (data.external_event_id) {
    const duplicate = await repo.findAttendanceLogByExternalEvent(
      resolvedCompanyId,
      source,
      data.external_event_id,
      client
    );
    if (duplicate) {
      if (options.skipDuplicates) {
        return { duplicate: true, existing: duplicate };
      }
      throw new ConflictError(
        `Duplicate external_event_id "${data.external_event_id}" for source "${source}"`
      );
    }
  }

  const parsedEvent = data.event_time ? parseFlexibleTimestamp(data.event_time) : new Date();
  if (!parsedEvent) {
    throw new BadRequestError('Invalid event_time provided');
  }
  const eventTimeIso = parsedEvent.toISOString();

  const inserted = await repo.createAttendanceLog(
    {
      company_id: resolvedCompanyId,
      branch_id: branchId,
      employee_id: Number(employee.id),
      attendance_event: data.attendance_event,
      event_time: eventTimeIso,
      attendance_source: source,
      device_name: data.device_name ?? null,
      device_identifier: data.device_identifier ?? null,
      external_event_id: data.external_event_id ?? null,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      remarks: data.remarks ?? null,
      recorded_by: userId ?? null,
    },
    client
  );

  let dailyAttendanceRow = null;
  if (data.sync_daily_attendance !== false) {
    const localInfo = getLocalDateAndMinutes(eventTimeIso, ATTENDANCE_DEFAULT_TIMEZONE);
    dailyAttendanceRow = await syncDailyAttendanceFromLogs({
      client,
      companyId: resolvedCompanyId,
      employeeId: Number(employee.id),
      branchId,
      attendanceDate: localInfo.date,
      userId,
      deductBreak: data.deduct_break ?? true,
    });
  }

  const fullLog = await repo.findAttendanceLogById(inserted.id, client);
  return {
    duplicate: false,
    logRow: fullLog,
    dailyAttendanceRow,
  };
};

export const getAttendanceLogs = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findAttendanceLogs({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    logs: toAttendanceLogsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllAttendanceLogs = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await repo.findAllAttendanceLogs({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toAttendanceLogsDTO(rows);
};

export const getAttendanceLogStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return repo.getAttendanceLogStats(effectiveCompanyId, query);
};

export const getAttendanceLogsByEmployee = async (employeeId, query = {}, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const rows = await repo.findAttendanceLogsByEmployeeId(
    employee.company_id,
    employee.id,
    query,
    pool
  );
  return toAttendanceLogsDTO(rows);
};

export const getAttendanceLogById = async (id, user = null) => {
  const row = await repo.findAttendanceLogById(id);
  if (!row) throw new NotFoundError(`Attendance log with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toAttendanceLogDTO(row);
};

export const recordPunchLog = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);

    const { logRow, dailyAttendanceRow } = await insertSinglePunchInsideTx(
      client,
      data,
      companyId,
      userId,
      { skipDuplicates: false }
    );

    await recordAuditLog({
      client,
      companyId,
      userId,
      module: 'EMPLOYEE_ATTENDANCE_LOG',
      action: 'CREATE',
      entityName: 'employee_attendance_logs',
      entityId: logRow.id,
      newValues: logRow,
      requestContext,
    });

    await client.query('COMMIT');
    return {
      ...toAttendanceLogDTO(logRow),
      daily_attendance: dailyAttendanceRow ? toAttendanceDTO(dailyAttendanceRow) : null,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError('Duplicate attendance punch log external_event_id');
    }
    throw error;
  } finally {
    client.release();
  }
};

export const syncDevicePunchLogs = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const insertedLogs = [];
    const skippedExternalEventIds = [];
    const dailyMap = new Map();

    for (const item of data.logs) {
      const employee = await verifyEmployeeInCompany(client, item.employee_id, requestedCompanyId);
      assertTenantAccess(user, employee.company_id);
      const companyId = Number(employee.company_id);

      const res = await insertSinglePunchInsideTx(client, item, companyId, userId, {
        skipDuplicates: data.skip_duplicates ?? true,
      });

      if (res.duplicate) {
        if (item.external_event_id) skippedExternalEventIds.push(item.external_event_id);
        continue;
      }

      insertedLogs.push(res.logRow);
      if (res.dailyAttendanceRow) {
        dailyMap.set(Number(res.dailyAttendanceRow.id), res.dailyAttendanceRow);
      }
    }

    if (insertedLogs.length > 0) {
      await recordAuditLog({
        client,
        companyId: Number(insertedLogs[0].company_id),
        userId,
        module: 'EMPLOYEE_ATTENDANCE_LOG',
        action: 'SYNC_BATCH',
        entityName: 'employee_attendance_logs',
        entityId: insertedLogs[0].id,
        newValues: {
          inserted_count: insertedLogs.length,
          skipped_count: skippedExternalEventIds.length,
        },
        requestContext,
      });
    }

    await client.query('COMMIT');
    return {
      inserted_count: insertedLogs.length,
      skipped_count: skippedExternalEventIds.length,
      skipped_external_event_ids: skippedExternalEventIds,
      logs: toAttendanceLogsDTO(insertedLogs),
      daily_attendance: Array.from(dailyMap.values()).map(toAttendanceDTO),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError('Duplicate attendance punch log external_event_id');
    }
    throw error;
  } finally {
    client.release();
  }
};

export const deleteAttendanceLog = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findAttendanceLogById(id, client);
    if (!existing) throw new NotFoundError(`Attendance log with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const companyId = Number(existing.company_id);
    const localInfo = getLocalDateAndMinutes(existing.event_time, ATTENDANCE_DEFAULT_TIMEZONE);

    await repo.deleteAttendanceLog(id, companyId, client);

    // Recompute existing daily attendance rollup for that employee & date if present
    const existingDaily = await attendanceRepo.findAttendanceByEmployeeAndDate(
      companyId,
      existing.employee_id,
      localInfo.date,
      client
    );
    if (existingDaily) {
      await syncDailyAttendanceFromLogs({
        client,
        companyId,
        employeeId: Number(existing.employee_id),
        branchId: Number(existing.branch_id),
        attendanceDate: localInfo.date,
        userId,
        deductBreak: true,
      });
    }

    await recordAuditLog({
      client,
      companyId,
      userId,
      module: 'EMPLOYEE_ATTENDANCE_LOG',
      action: 'DELETE',
      entityName: 'employee_attendance_logs',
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
