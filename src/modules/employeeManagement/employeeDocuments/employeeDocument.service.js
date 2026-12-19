import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeDocument.repository.js';
import { EMPLOYEE_DOCUMENT_TYPE_CATALOG } from './employeeDocument.types.js';
import { toEmployeeDocumentDTO, toEmployeeDocumentsDTO } from './employeeDocument.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { deleteFileByUrl } from '../../../shared/utils/file.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveCompanyScopedActorId,
  verifyEmployeeInCompany,
  encryptSensitiveValue,
  formatDateOnly,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getDocumentTypesCatalog = () => EMPLOYEE_DOCUMENT_TYPE_CATALOG;

export const getEmployeeDocuments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const revealSensitive = query.reveal === 'true' || query.reveal === true;
  const { rows, total, page, limit } = await repo.findDocuments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    documents: toEmployeeDocumentsDTO(rows, { revealSensitive }),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllEmployeeDocuments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const revealSensitive = query.reveal === 'true' || query.reveal === true;
  const rows = await repo.findAllDocuments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toEmployeeDocumentsDTO(rows, { revealSensitive });
};

export const getEmployeeDocumentsByEmployee = async (employeeId, query = {}, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const revealSensitive = query.reveal === 'true' || query.reveal === true;
  const rows = await repo.findDocumentsByEmployeeId(employee.company_id, employee.id, pool);
  return toEmployeeDocumentsDTO(rows, { revealSensitive });
};

export const getEmployeeDocumentById = async (id, query = {}, user = null) => {
  const row = await repo.findDocumentById(id);
  if (!row) throw new NotFoundError(`Employee document with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  const revealSensitive = query.reveal === 'true' || query.reveal === true;
  return toEmployeeDocumentDTO(row, { revealSensitive });
};

export const createEmployeeDocument = async (
  data,
  userOrId = null,
  requestContext = null,
  uploadedFileMeta = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);

    const companyScopedUploadedBy = await resolveCompanyScopedActorId(
      client,
      user,
      userId,
      companyId
    );

    const encryptedDocNum = data.document_number
      ? encryptSensitiveValue(data.document_number)
      : null;

    const created = await repo.createDocument(
      {
        company_id: companyId,
        employee_id: employee.id,
        document_type: data.document_type,
        document_number_encrypted: encryptedDocNum,
        file_name: uploadedFileMeta?.file_name || data.file_name,
        file_url: uploadedFileMeta?.file_url ?? data.file_url ?? null,
        file_key: uploadedFileMeta?.file_key ?? data.file_key ?? null,
        mime_type: uploadedFileMeta?.mime_type ?? data.mime_type ?? null,
        file_size_bytes: uploadedFileMeta?.file_size_bytes ?? data.file_size_bytes ?? null,
        issue_date: data.issue_date ?? null,
        expiry_date: data.expiry_date ?? null,
        verification_status: 'pending',
        remarks: data.remarks ?? null,
        uploaded_by: companyScopedUploadedBy,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPLOAD',
      module: 'employee_documents',
      entityType: 'EmployeeDocument',
      entityId: created.id,
      entityName: `${created.document_type}: ${created.file_name}`,
      companyId: created.company_id,
      userId,
      description: `Uploaded document "${created.file_name}" (${created.document_type}) for employee #${created.employee_id}`,
      oldData: null,
      newData: { ...created, document_number_encrypted: '[REDACTED]' },
      requestContext,
    });

    return toEmployeeDocumentDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    const cleanupUrl = uploadedFileMeta?.file_url || data.file_url;
    if (cleanupUrl && String(cleanupUrl).startsWith('/uploads/employees/')) {
      await deleteFileByUrl(cleanupUrl);
    }
    throw err;
  } finally {
    client.release();
  }
};

export const updateEmployeeDocument = async (
  id,
  data,
  userOrId = null,
  requestContext = null,
  uploadedFileMeta = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findDocumentById(id, client);
    if (!existing) throw new NotFoundError(`Employee document with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const nextIssue =
      data.issue_date !== undefined ? data.issue_date : formatDateOnly(existing.issue_date);
    const nextExpiry =
      data.expiry_date !== undefined ? data.expiry_date : formatDateOnly(existing.expiry_date);
    if (nextIssue && nextExpiry && nextExpiry < nextIssue) {
      throw new BadRequestError('expiry_date cannot be earlier than issue_date');
    }

    const payload = {};
    if (data.document_type !== undefined) payload.document_type = data.document_type;
    if (data.document_number !== undefined) {
      payload.document_number_encrypted = data.document_number
        ? encryptSensitiveValue(data.document_number)
        : null;
    }
    if (uploadedFileMeta?.file_name || data.file_name !== undefined) {
      payload.file_name = uploadedFileMeta?.file_name || data.file_name;
    }
    if (uploadedFileMeta?.file_url || data.file_url !== undefined) {
      payload.file_url = uploadedFileMeta?.file_url ?? data.file_url;
    }
    if (uploadedFileMeta?.file_key || data.file_key !== undefined) {
      payload.file_key = uploadedFileMeta?.file_key ?? data.file_key;
    }
    if (uploadedFileMeta?.mime_type || data.mime_type !== undefined) {
      payload.mime_type = uploadedFileMeta?.mime_type ?? data.mime_type;
    }
    if (
      uploadedFileMeta?.file_size_bytes !== undefined ||
      data.file_size_bytes !== undefined
    ) {
      payload.file_size_bytes = uploadedFileMeta?.file_size_bytes ?? data.file_size_bytes;
    }
    if (data.issue_date !== undefined) payload.issue_date = data.issue_date;
    if (data.expiry_date !== undefined) payload.expiry_date = data.expiry_date;
    if (data.remarks !== undefined) payload.remarks = data.remarks;

    const updated = await repo.updateDocument(id, payload, client);
    await client.query('COMMIT');

    if (
      uploadedFileMeta?.file_url &&
      existing.file_url &&
      existing.file_url !== uploadedFileMeta.file_url &&
      String(existing.file_url).startsWith('/uploads/employees/')
    ) {
      await deleteFileByUrl(existing.file_url);
    }

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employee_documents',
      entityType: 'EmployeeDocument',
      entityId: updated.id,
      entityName: `${updated.document_type}: ${updated.file_name}`,
      companyId: updated.company_id,
      userId,
      description: `Updated employee document #${updated.id}`,
      oldData: { ...existing, document_number_encrypted: '[REDACTED]' },
      newData: { ...updated, document_number_encrypted: '[REDACTED]' },
      requestContext,
    });

    return toEmployeeDocumentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    if (
      uploadedFileMeta?.file_url &&
      String(uploadedFileMeta.file_url).startsWith('/uploads/employees/')
    ) {
      await deleteFileByUrl(uploadedFileMeta.file_url);
    }
    throw err;
  } finally {
    client.release();
  }
};

export const verifyEmployeeDocument = async (
  id,
  { verification_status, remarks },
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findDocumentById(id, client);
    if (!existing) throw new NotFoundError(`Employee document with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const isPending = verification_status === 'pending';
    const verifiedBy = isPending
      ? null
      : await resolveCompanyScopedActorId(client, user, userId, existing.company_id) || userId;

    const payload = {
      verification_status,
      verified_by: verifiedBy,
      verified_at: isPending ? null : new Date(),
      ...(remarks !== undefined ? { remarks } : {}),
    };

    const updated = await repo.updateDocument(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'VERIFY',
      module: 'employee_documents',
      entityType: 'EmployeeDocument',
      entityId: updated.id,
      entityName: `${updated.document_type}: ${updated.file_name}`,
      companyId: updated.company_id,
      userId,
      description: `Set document #${updated.id} verification_status to ${verification_status}`,
      oldData: { ...existing, document_number_encrypted: '[REDACTED]' },
      newData: { ...updated, document_number_encrypted: '[REDACTED]' },
      requestContext,
    });

    return toEmployeeDocumentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteEmployeeDocument = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findDocumentById(id, client);
    if (!existing) throw new NotFoundError(`Employee document with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    await repo.deleteDocument(existing.company_id, id, client);
    await client.query('COMMIT');

    if (existing.file_url && String(existing.file_url).startsWith('/uploads/employees/')) {
      await deleteFileByUrl(existing.file_url);
    }

    await recordAuditLog({
      action: 'DELETE',
      module: 'employee_documents',
      entityType: 'EmployeeDocument',
      entityId: existing.id,
      entityName: `${existing.document_type}: ${existing.file_name}`,
      companyId: existing.company_id,
      userId,
      description: `Deleted employee document #${existing.id}`,
      oldData: { ...existing, document_number_encrypted: '[REDACTED]' },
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
