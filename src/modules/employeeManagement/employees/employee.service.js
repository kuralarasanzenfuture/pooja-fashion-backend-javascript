import { getDatabasePool } from '../../../database/connection.js';
import * as employeeRepo from './employee.repository.js';
import * as branchRepo from '../employeeBranchAssignments/employeeBranchAssignment.repository.js';
import * as contactRepo from '../employeeEmergencyContacts/employeeEmergencyContact.repository.js';
import * as bankRepo from '../employeeBankAccounts/employeeBankAccount.repository.js';
import { toEmployeeDTO, toEmployeesDTO } from './employee.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { deleteFileByUrl } from '../../../shared/utils/file.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCompanyExists,
  verifyDepartmentInCompany,
  verifyDesignationInCompany,
  verifyEmployeeInCompany,
  verifyBranchInCompany,
  verifyUserInCompany,
  normalizeUpperCode,
  generateNextPrefixedCode,
  encryptSensitiveValue,
  extractLast4Digits,
  formatDateOnly,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const copyCurrentToPermanentAddress = (payload = {}, fallbackRow = {}) => {
  const copyFlag =
    payload.permanent_address_same_as_current !== undefined
      ? Boolean(payload.permanent_address_same_as_current)
      : Boolean(fallbackRow.permanent_address_same_as_current);

  if (!copyFlag) return payload;

  return {
    ...payload,
    permanent_address_same_as_current: true,
    permanent_address_line1:
      payload.current_address_line1 !== undefined
        ? payload.current_address_line1
        : fallbackRow.current_address_line1 ?? null,
    permanent_address_line2:
      payload.current_address_line2 !== undefined
        ? payload.current_address_line2
        : fallbackRow.current_address_line2 ?? null,
    permanent_area:
      payload.current_area !== undefined ? payload.current_area : fallbackRow.current_area ?? null,
    permanent_city:
      payload.current_city !== undefined ? payload.current_city : fallbackRow.current_city ?? null,
    permanent_district:
      payload.current_district !== undefined
        ? payload.current_district
        : fallbackRow.current_district ?? null,
    permanent_state:
      payload.current_state !== undefined
        ? payload.current_state
        : fallbackRow.current_state ?? null,
    permanent_country:
      payload.current_country !== undefined
        ? payload.current_country
        : fallbackRow.current_country ?? 'India',
    permanent_postal_code:
      payload.current_postal_code !== undefined
        ? payload.current_postal_code
        : fallbackRow.current_postal_code ?? null,
  };
};

const formatEmployeeName = (row = {}) =>
  [row.first_name, row.middle_name, row.last_name]
    .map((p) => (p ? String(p).trim() : ''))
    .filter(Boolean)
    .join(' ');

export const getEmployees = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await employeeRepo.findEmployees({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    employees: toEmployeesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllEmployees = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await employeeRepo.findAllEmployees({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toEmployeesDTO(rows);
};

export const getEmployeeStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return employeeRepo.getEmployeeStats(effectiveCompanyId);
};

export const checkEmployeeCode = async (query = {}, user = null) => {
  const companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');
  const code = normalizeUpperCode(query.employee_code);
  const exists = await employeeRepo.existsByCode(
    companyId,
    code,
    query.exclude_id || query.excludeId || null
  );
  return {
    exists,
    employee_code: code,
    company_id: String(companyId),
  };
};

export const getEmployeeByCode = async (companyIdInput, employeeCode, user = null) => {
  const companyId = resolveEffectiveCompanyId(user, companyIdInput);
  if (!companyId) throw new BadRequestError('company_id is required');
  const row = await employeeRepo.findEmployeeByCode(companyId, employeeCode);
  if (!row) {
    throw new NotFoundError(
      `Employee with code '${employeeCode}' not found for company ${companyId}`
    );
  }
  return toEmployeeDTO(row);
};

export const getEmployeeById = async (id, user = null) => {
  const row = await employeeRepo.findEmployeeById(id);
  if (!row) throw new NotFoundError(`Employee with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toEmployeeDTO(row);
};

export const getEmployeeSummaryById = async (id, user = null, options = {}) => {
  const row = await employeeRepo.findEmployeeById(id);
  if (!row) throw new NotFoundError(`Employee with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);

  const relations = await employeeRepo.findEmployeeRelations(row.company_id, row.id);
  return toEmployeeDTO(
    {
      ...row,
      ...relations,
    },
    options
  );
};

const insertInlineRelations = async (client, companyId, employeeId, actorId, payload = {}) => {
  if (Array.isArray(payload.branch_assignments) && payload.branch_assignments.length > 0) {
    for (const item of payload.branch_assignments) {
      await verifyBranchInCompany(client, item.branch_id, companyId);
      const isPrimary = item.assignment_status === 'active' && Boolean(item.is_primary);
      if (isPrimary) {
        await branchRepo.clearPrimaryBranch(companyId, employeeId, null, client);
      }
      await branchRepo.createAssignment(
        {
          company_id: companyId,
          employee_id: employeeId,
          branch_id: item.branch_id,
          is_primary: isPrimary,
          effective_from: item.effective_from,
          effective_to: item.effective_to ?? null,
          assignment_status: item.assignment_status ?? 'active',
          created_by: actorId,
        },
        client
      );
    }
  }

  if (Array.isArray(payload.emergency_contacts) && payload.emergency_contacts.length > 0) {
    for (const item of payload.emergency_contacts) {
      if (item.is_primary) {
        await contactRepo.clearPrimaryContact(companyId, employeeId, null, client);
      }
      await contactRepo.createContact(
        {
          company_id: companyId,
          employee_id: employeeId,
          contact_name: item.contact_name,
          relationship: item.relationship,
          mobile: item.mobile,
          alternate_mobile: item.alternate_mobile ?? null,
          is_primary: Boolean(item.is_primary),
        },
        client
      );
    }
  }

  if (Array.isArray(payload.bank_accounts) && payload.bank_accounts.length > 0) {
    for (const item of payload.bank_accounts) {
      const isActive = item.is_active !== false;
      const isPrimary = isActive && Boolean(item.is_primary);
      if (isPrimary) {
        await bankRepo.clearPrimaryBank(companyId, employeeId, null, client);
      }
      await bankRepo.createBankAccount(
        {
          company_id: companyId,
          employee_id: employeeId,
          bank_name: item.bank_name,
          branch_name: item.branch_name ?? null,
          account_holder_name: item.account_holder_name,
          account_number_encrypted: encryptSensitiveValue(item.account_number),
          account_number_last4: extractLast4Digits(item.account_number),
          account_type: item.account_type ?? 'salary',
          ifsc_code: item.ifsc_code ?? null,
          is_primary: isPrimary,
          is_active: isActive,
        },
        client
      );
    }
  }
};

export const createEmployee = async (
  data,
  userOrId = null,
  requestContext = null,
  uploadedPhoto = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const employeeCode = data.employee_code
      ? normalizeUpperCode(data.employee_code)
      : await generateNextPrefixedCode(client, 'employees', 'employee_code', companyId, 'EMP-', 4);

    if (await employeeRepo.existsByCode(companyId, employeeCode, null, client)) {
      throw new ConflictError(`Employee code '${employeeCode}' already exists in this company`);
    }

    const email = data.email ? String(data.email).trim().toLowerCase() : null;
    if (email && (await employeeRepo.existsByEmail(companyId, email, null, client))) {
      throw new ConflictError(`Employee email '${email}' is already registered in this company`);
    }

    const mobile = String(data.mobile).trim();
    if (await employeeRepo.existsByMobile(companyId, mobile, null, client)) {
      throw new ConflictError(`Employee mobile '${mobile}' is already registered in this company`);
    }

    let linkedUserId = null;
    if (data.user_id !== undefined && data.user_id !== null) {
      await verifyUserInCompany(client, data.user_id, companyId);
      linkedUserId = Number(data.user_id);
    }

    let deptRow = null;
    if (data.department_id !== undefined && data.department_id !== null) {
      deptRow = await verifyDepartmentInCompany(client, data.department_id, companyId);
    }

    let desigRow = null;
    if (data.designation_id !== undefined && data.designation_id !== null) {
      desigRow = await verifyDesignationInCompany(client, data.designation_id, companyId, {
        departmentId: deptRow ? deptRow.id : null,
      });
      if (!deptRow && desigRow.department_id) {
        deptRow = await verifyDepartmentInCompany(client, desigRow.department_id, companyId);
      }
    }

    if (data.reporting_manager_id !== undefined && data.reporting_manager_id !== null) {
      await verifyEmployeeInCompany(client, data.reporting_manager_id, companyId);
    }

    const addressSynced = copyCurrentToPermanentAddress({
      ...data,
      current_country: data.current_country ?? 'India',
      permanent_country: data.permanent_country ?? 'India',
    });

    const created = await employeeRepo.createEmployee(
      {
        ...addressSynced,
        company_id: companyId,
        user_id: linkedUserId,
        employee_code: employeeCode,
        first_name: data.first_name.trim(),
        middle_name: data.middle_name ?? null,
        last_name: data.last_name ?? null,
        email,
        mobile,
        department_id: deptRow ? Number(deptRow.id) : null,
        designation_id: desigRow ? Number(desigRow.id) : null,
        employment_type: data.employment_type ?? 'permanent',
        employment_status: data.employment_status ?? 'active',
        profile_image_url: uploadedPhoto?.profile_image_url ?? data.profile_image_url ?? null,
        profile_image_key: uploadedPhoto?.profile_image_key ?? data.profile_image_key ?? null,
        created_by: userId,
        updated_by: userId,
      },
      client
    );

    await insertInlineRelations(client, companyId, created.id, userId, data);

    const refreshed = await employeeRepo.findEmployeeById(created.id, client);
    const relations = await employeeRepo.findEmployeeRelations(companyId, created.id, client);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'employees',
      entityType: 'Employee',
      entityId: refreshed.id,
      entityName: `${refreshed.employee_code} - ${formatEmployeeName(refreshed)}`,
      companyId: refreshed.company_id,
      userId,
      description: `Created employee ${refreshed.employee_code}`,
      oldData: null,
      newData: refreshed,
      requestContext,
    });

    return toEmployeeDTO({ ...refreshed, ...relations });
  } catch (err) {
    await client.query('ROLLBACK');
    const photoUrl = uploadedPhoto?.profile_image_url;
    if (photoUrl && String(photoUrl).startsWith('/uploads/employees/')) {
      await deleteFileByUrl(photoUrl);
    }
    throw err;
  } finally {
    client.release();
  }
};

export const updateEmployee = async (
  id,
  data,
  userOrId = null,
  requestContext = null,
  uploadedPhoto = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await employeeRepo.findEmployeeById(id, client);
    if (!existing) throw new NotFoundError(`Employee with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const companyId = Number(existing.company_id);
    const payload = { updated_by: userId };

    if (data.employee_code !== undefined) {
      const normalized = normalizeUpperCode(data.employee_code);
      if (await employeeRepo.existsByCode(companyId, normalized, id, client)) {
        throw new ConflictError(`Employee code '${normalized}' already exists in this company`);
      }
      payload.employee_code = normalized;
    }

    if (data.email !== undefined) {
      const email = data.email ? String(data.email).trim().toLowerCase() : null;
      if (email && (await employeeRepo.existsByEmail(companyId, email, id, client))) {
        throw new ConflictError(`Employee email '${email}' is already registered in this company`);
      }
      payload.email = email;
    }

    if (data.mobile !== undefined) {
      const mobile = String(data.mobile).trim();
      if (await employeeRepo.existsByMobile(companyId, mobile, id, client)) {
        throw new ConflictError(`Employee mobile '${mobile}' is already registered in this company`);
      }
      payload.mobile = mobile;
    }

    if (data.user_id !== undefined) {
      if (data.user_id === null) {
        payload.user_id = null;
      } else {
        await verifyUserInCompany(client, data.user_id, companyId, id);
        payload.user_id = Number(data.user_id);
      }
    }

    let nextDepartmentId =
      data.department_id !== undefined ? data.department_id : existing.department_id;
    if (data.department_id !== undefined) {
      if (data.department_id === null) {
        payload.department_id = null;
        nextDepartmentId = null;
      } else {
        const dept = await verifyDepartmentInCompany(client, data.department_id, companyId);
        payload.department_id = Number(dept.id);
        nextDepartmentId = Number(dept.id);
      }
    }

    if (data.designation_id !== undefined) {
      if (data.designation_id === null) {
        payload.designation_id = null;
      } else {
        const desig = await verifyDesignationInCompany(client, data.designation_id, companyId, {
          departmentId: nextDepartmentId,
        });
        payload.designation_id = Number(desig.id);
      }
    }

    if (data.reporting_manager_id !== undefined) {
      if (data.reporting_manager_id === null) {
        payload.reporting_manager_id = null;
      } else {
        if (Number(data.reporting_manager_id) === Number(id)) {
          throw new BadRequestError('An employee cannot be their own reporting manager');
        }
        await verifyEmployeeInCompany(client, data.reporting_manager_id, companyId);
        payload.reporting_manager_id = Number(data.reporting_manager_id);
      }
    }

    const nextJoining = data.joining_date ?? formatDateOnly(existing.joining_date);
    const nextLeaving =
      data.leaving_date !== undefined ? data.leaving_date : formatDateOnly(existing.leaving_date);
    if (nextJoining && nextLeaving && nextLeaving < nextJoining) {
      throw new BadRequestError('leaving_date cannot be earlier than joining_date');
    }

    const directFields = [
      'first_name',
      'middle_name',
      'last_name',
      'alternate_mobile',
      'gender',
      'date_of_birth',
      'blood_group',
      'current_address_line1',
      'current_address_line2',
      'current_area',
      'current_city',
      'current_district',
      'current_state',
      'current_country',
      'current_postal_code',
      'permanent_address_line1',
      'permanent_address_line2',
      'permanent_area',
      'permanent_city',
      'permanent_district',
      'permanent_state',
      'permanent_country',
      'permanent_postal_code',
      'permanent_address_same_as_current',
      'joining_date',
      'confirmation_date',
      'leaving_date',
      'employment_type',
      'employment_status',
      'notes',
    ];
    for (const field of directFields) {
      if (data[field] !== undefined) {
        payload[field] = data[field];
      }
    }

    if (uploadedPhoto?.profile_image_url) {
      payload.profile_image_url = uploadedPhoto.profile_image_url;
      payload.profile_image_key = uploadedPhoto.profile_image_key;
    } else {
      if (data.profile_image_url !== undefined) payload.profile_image_url = data.profile_image_url;
      if (data.profile_image_key !== undefined) payload.profile_image_key = data.profile_image_key;
    }

    const finalPayload = copyCurrentToPermanentAddress(payload, existing);

    const updated = await employeeRepo.updateEmployee(id, finalPayload, client);
    await client.query('COMMIT');

    if (
      uploadedPhoto?.profile_image_url &&
      existing.profile_image_url &&
      existing.profile_image_url !== uploadedPhoto.profile_image_url &&
      String(existing.profile_image_url).startsWith('/uploads/employees/')
    ) {
      await deleteFileByUrl(existing.profile_image_url);
    }

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employees',
      entityType: 'Employee',
      entityId: updated.id,
      entityName: `${updated.employee_code} - ${formatEmployeeName(updated)}`,
      companyId: updated.company_id,
      userId,
      description: `Updated employee ${updated.employee_code}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toEmployeeDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    if (
      uploadedPhoto?.profile_image_url &&
      String(uploadedPhoto.profile_image_url).startsWith('/uploads/employees/')
    ) {
      await deleteFileByUrl(uploadedPhoto.profile_image_url);
    }
    throw err;
  } finally {
    client.release();
  }
};

export const uploadEmployeePhoto = async (id, uploadedPhoto, userOrId = null, requestContext = null) => {
  if (!uploadedPhoto?.profile_image_url) {
    throw new BadRequestError('No image file uploaded');
  }
  return updateEmployee(id, {}, userOrId, requestContext, uploadedPhoto);
};

export const deleteEmployeePhoto = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await employeeRepo.findEmployeeById(id);
  if (!existing) throw new NotFoundError(`Employee with ID ${id} not found`);
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const updated = await employeeRepo.updateEmployee(
      id,
      { profile_image_url: null, profile_image_key: null, updated_by: userId },
      client
    );
    await client.query('COMMIT');

    if (existing.profile_image_url && String(existing.profile_image_url).startsWith('/uploads/employees/')) {
      await deleteFileByUrl(existing.profile_image_url);
    }

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employees',
      entityType: 'Employee',
      entityId: updated.id,
      entityName: `${updated.employee_code} - ${formatEmployeeName(updated)}`,
      companyId: updated.company_id,
      userId,
      description: `Removed profile photo for employee ${updated.employee_code}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toEmployeeDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateEmployeeStatus = async (
  id,
  { employment_status, leaving_date, confirmation_date },
  userOrId = null,
  requestContext = null
) => {
  const payload = { employment_status };
  if (leaving_date !== undefined) payload.leaving_date = leaving_date;
  if (confirmation_date !== undefined) payload.confirmation_date = confirmation_date;
  return updateEmployee(id, payload, userOrId, requestContext);
};

export const deleteEmployee = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await employeeRepo.findEmployeeById(id, client);
    if (!existing) throw new NotFoundError(`Employee with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const referenced = await employeeRepo.isEmployeeReferenced(existing.company_id, id, client);
    if (referenced) {
      throw new ConflictError(
        `Employee "${formatEmployeeName(existing)}" has related branch, contact, bank, document, or subordinate records and cannot be deleted (update status to inactive instead)`
      );
    }

    await employeeRepo.deleteEmployee(existing.company_id, id, client);
    await client.query('COMMIT');

    if (existing.profile_image_url && String(existing.profile_image_url).startsWith('/uploads/employees/')) {
      await deleteFileByUrl(existing.profile_image_url);
    }

    await recordAuditLog({
      action: 'DELETE',
      module: 'employees',
      entityType: 'Employee',
      entityId: existing.id,
      entityName: `${existing.employee_code} - ${formatEmployeeName(existing)}`,
      companyId: existing.company_id,
      userId,
      description: `Deleted employee ${existing.employee_code}`,
      oldData: existing,
      newData: null,
      requestContext,
    });

    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
