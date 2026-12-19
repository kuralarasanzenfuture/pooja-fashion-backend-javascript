import { EMPLOYEE_DOCUMENT_TYPE_LABELS } from './employeeDocument.types.js';
import {
  decryptSensitiveValue,
  maskSensitiveNumber,
  formatDateOnly,
  toIsoString,
} from '../shared/employeeManagement.utils.js';

const computeIsExpired = (expiryDateStr) => {
  if (!expiryDateStr) return false;
  const today = new Date().toISOString().slice(0, 10);
  return expiryDateStr < today;
};

export const toEmployeeDocumentDTO = (row, { revealSensitive = false } = {}) => {
  if (!row) return null;

  const issueDate = formatDateOnly(row.issue_date);
  const expiryDate = formatDateOnly(row.expiry_date);
  const decryptedNum = decryptSensitiveValue(row.document_number_encrypted);

  const dto = {
    id: String(row.id),
    company_id: String(row.company_id),
    employee_id: String(row.employee_id),
    employee_code: row.employee_code || null,
    employee_name: row.employee_name || null,
    document_type: row.document_type,
    document_type_label:
      EMPLOYEE_DOCUMENT_TYPE_LABELS[row.document_type] || row.document_type,
    document_number_masked: decryptedNum ? maskSensitiveNumber(decryptedNum, 4) : null,
    has_document_number: Boolean(row.document_number_encrypted),
    file_name: row.file_name,
    file_url: row.file_url || null,
    file_key: row.file_key || null,
    mime_type: row.mime_type || null,
    file_size_bytes:
      row.file_size_bytes !== null && row.file_size_bytes !== undefined
        ? Number(row.file_size_bytes)
        : null,
    issue_date: issueDate,
    expiry_date: expiryDate,
    is_expired: computeIsExpired(expiryDate),
    verification_status: row.verification_status,
    verified_by:
      row.verified_by !== null && row.verified_by !== undefined ? String(row.verified_by) : null,
    verified_at: toIsoString(row.verified_at),
    remarks: row.remarks || null,
    uploaded_by:
      row.uploaded_by !== null && row.uploaded_by !== undefined ? String(row.uploaded_by) : null,
    uploaded_at: toIsoString(row.uploaded_at),
  };

  if (revealSensitive && decryptedNum) {
    dto.document_number = decryptedNum;
  }

  return dto;
};

export const toEmployeeDocumentsDTO = (rows = [], options = {}) => {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => toEmployeeDocumentDTO(row, options)).filter(Boolean);
};
