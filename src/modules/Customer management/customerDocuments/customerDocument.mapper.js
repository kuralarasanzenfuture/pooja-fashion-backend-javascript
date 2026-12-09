import { toIsoString } from '../shared/customerManagement.utils.js';

export const toCustomerDocumentDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    customer_id: String(row.customer_id),
    customer_code: row.customer_code || null,
    customer_name: row.customer_name || null,
    document_type: row.document_type,
    document_number: row.document_number || null,
    file_name: row.file_name,
    file_key: row.file_key,
    file_url: row.file_url || null,
    mime_type: row.mime_type || null,
    file_size:
      row.file_size !== null && row.file_size !== undefined ? Number(row.file_size) : null,
    remarks: row.remarks || null,
    uploaded_by: row.uploaded_by ? String(row.uploaded_by) : null,
    uploaded_at: toIsoString(row.uploaded_at),
  };
};

export const toCustomerDocumentsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toCustomerDocumentDTO).filter(Boolean);
};

