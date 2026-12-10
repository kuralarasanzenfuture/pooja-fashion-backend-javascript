import { toIsoString } from '../shared/supplierManagement.utils.js';

const formatDateOnly = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (!str) return null;
  return str.length >= 10 ? str.slice(0, 10) : str;
};

const computeIsExpired = (expiryDateStr) => {
  if (!expiryDateStr) return false;
  const today = new Date().toISOString().slice(0, 10);
  return expiryDateStr < today;
};

export const toSupplierDocumentDTO = (row) => {
  if (!row) return null;

  const expiryDate = formatDateOnly(row.expiry_date);

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    supplier_id: String(row.supplier_id),
    supplier_code: row.supplier_code || null,
    supplier_name: row.supplier_name || null,
    document_type: row.document_type,
    document_number: row.document_number || null,
    file_name: row.file_name,
    file_key: row.file_key,
    file_url: row.file_url || null,
    mime_type: row.mime_type || null,
    file_size:
      row.file_size !== null && row.file_size !== undefined ? Number(row.file_size) : null,
    expiry_date: expiryDate,
    is_expired: computeIsExpired(expiryDate),
    uploaded_by: row.uploaded_by ? String(row.uploaded_by) : null,
    uploaded_at: toIsoString(row.uploaded_at),
  };
};

export const toSupplierDocumentsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toSupplierDocumentDTO).filter(Boolean);
};

