import { getDatabasePool } from '../../../database/connection.js';
import * as docRepo from './supplierDocument.repository.js';
import { toSupplierDocumentDTO, toSupplierDocumentsDTO } from './supplierDocument.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { deleteFileByUrl } from '../../../shared/utils/file.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveCompanyScopedActorId,
  verifySupplierBelongsToCompany,
} from '../shared/supplierManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getSupplierDocuments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await docRepo.findSupplierDocuments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    documents: toSupplierDocumentsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getSupplierDocumentsBySupplierId = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId);
  assertTenantAccess(user, supplier.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await docRepo.findDocumentsBySupplierId(supplier.id, supplier.company_id);
  return toSupplierDocumentsDTO(rows);
};

export const getSupplierDocumentById = async (id, user = null) => {
  const row = await docRepo.findDocumentById(id);
  if (!row) {
    throw new NotFoundError(`Supplier document with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toSupplierDocumentDTO(row);
};

export const createSupplierDocument = async (
  data,
  userOrId = null,
  requestContext = null,
  uploadedFileMeta = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();

  try {
    const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
    const supplier = await verifySupplierBelongsToCompany(
      pool,
      data.supplier_id,
      requestedCompanyId
    );
    assertTenantAccess(user, supplier.company_id);

    const companyId = Number(supplier.company_id);
    const companyScopedUploadedBy = await resolveCompanyScopedActorId(pool, user, userId, companyId);

    const created = await docRepo.createSupplierDocument({
      ...data,
      company_id: companyId,
      uploaded_by: companyScopedUploadedBy,
    });

    await recordAuditLog({
      action: 'UPLOAD',
      module: 'supplier_documents',
      entityType: 'SupplierDocument',
      entityId: created.id,
      entityName: `${created.document_type}: ${created.file_name}`,
      companyId: created.company_id,
      userId,
      description: `Uploaded document "${created.file_name}" (${created.document_type}) for supplier #${created.supplier_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toSupplierDocumentDTO(created);
  } catch (err) {
    const cleanupUrl = uploadedFileMeta?.file_url || data.file_url;
    if (cleanupUrl && String(cleanupUrl).startsWith('/uploads/suppliers/')) {
      await deleteFileByUrl(cleanupUrl);
    }
    throw err;
  }
};

export const updateSupplierDocument = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await docRepo.findDocumentById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier document with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const updated = await docRepo.updateSupplierDocument(id, data);

  await recordAuditLog({
    action: 'UPDATE',
    module: 'supplier_documents',
    entityType: 'SupplierDocument',
    entityId: id,
    entityName: `${updated.document_type}: ${updated.file_name}`,
    companyId: existing.company_id,
    userId,
    description: `Updated supplier document #${id}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toSupplierDocumentDTO(updated);
};

export const deleteSupplierDocument = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await docRepo.findDocumentById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier document with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  await docRepo.deleteSupplierDocument(id);

  if (existing.file_url && String(existing.file_url).startsWith('/uploads/suppliers/')) {
    await deleteFileByUrl(existing.file_url);
  }

  await recordAuditLog({
    action: 'DELETE',
    module: 'supplier_documents',
    entityType: 'SupplierDocument',
    entityId: id,
    entityName: `${existing.document_type}: ${existing.file_name}`,
    companyId: existing.company_id,
    userId,
    description: `Deleted supplier document #${id}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

