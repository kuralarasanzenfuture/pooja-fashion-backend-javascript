import { getDatabasePool } from '../../../database/connection.js';
import * as docRepo from './customerDocument.repository.js';
import { toCustomerDocumentDTO, toCustomerDocumentsDTO } from './customerDocument.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { deleteFileByUrl } from '../../../shared/utils/file.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCustomerBelongsToCompany,
} from '../shared/customerManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getCustomerDocuments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await docRepo.findCustomerDocuments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    documents: toCustomerDocumentsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getCustomerDocumentsByCustomerId = async (customerId, query = {}, user = null) => {
  const pool = getPool();
  const customer = await verifyCustomerBelongsToCompany(pool, customerId);
  assertTenantAccess(user, customer.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await docRepo.findDocumentsByCustomerId(customer.id, customer.company_id);
  return toCustomerDocumentsDTO(rows);
};

export const getCustomerDocumentById = async (id, user = null) => {
  const row = await docRepo.findDocumentById(id);
  if (!row) {
    throw new NotFoundError(`Customer document with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toCustomerDocumentDTO(row);
};

export const createCustomerDocument = async (
  data,
  userOrId = null,
  requestContext = null,
  uploadedFileMeta = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();

  try {
    const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
    const customer = await verifyCustomerBelongsToCompany(
      pool,
      data.customer_id,
      requestedCompanyId
    );
    assertTenantAccess(user, customer.company_id);

    const created = await docRepo.createCustomerDocument({
      ...data,
      company_id: Number(customer.company_id),
      uploaded_by: userId,
    });

    await recordAuditLog({
      action: 'UPLOAD',
      module: 'customer_documents',
      entityType: 'CustomerDocument',
      entityId: created.id,
      entityName: `${created.document_type}: ${created.file_name}`,
      companyId: created.company_id,
      userId,
      description: `Uploaded document "${created.file_name}" (${created.document_type}) for customer #${created.customer_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toCustomerDocumentDTO(created);
  } catch (err) {
    const cleanupUrl = uploadedFileMeta?.file_url || data.file_url;
    if (cleanupUrl && String(cleanupUrl).startsWith('/uploads/customers/')) {
      await deleteFileByUrl(cleanupUrl);
    }
    throw err;
  }
};

export const updateCustomerDocument = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await docRepo.findDocumentById(id);
  if (!existing) {
    throw new NotFoundError(`Customer document with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const updated = await docRepo.updateCustomerDocument(id, data);

  await recordAuditLog({
    action: 'UPDATE',
    module: 'customer_documents',
    entityType: 'CustomerDocument',
    entityId: updated.id,
    entityName: `${updated.document_type}: ${updated.file_name}`,
    companyId: updated.company_id,
    userId,
    description: `Updated document metadata #${updated.id} for customer #${updated.customer_id}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toCustomerDocumentDTO(updated);
};

export const deleteCustomerDocument = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await docRepo.findDocumentById(id);
  if (!existing) {
    throw new NotFoundError(`Customer document with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  await docRepo.deleteCustomerDocument(id);

  if (existing.file_url && String(existing.file_url).startsWith('/uploads/customers/')) {
    await deleteFileByUrl(existing.file_url);
  }

  await recordAuditLog({
    action: 'DELETE',
    module: 'customer_documents',
    entityType: 'CustomerDocument',
    entityId: existing.id,
    entityName: `${existing.document_type}: ${existing.file_name}`,
    companyId: existing.company_id,
    userId,
    description: `Deleted document "${existing.file_name}" (${existing.document_type}) for customer #${existing.customer_id}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

