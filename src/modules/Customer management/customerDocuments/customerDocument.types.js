/**
 * @fileoverview Customer Documents Types & Constants (040_customer_documents.sql)
 */

export const CUSTOMER_DOCUMENT_TYPES = Object.freeze({
  GST_CERTIFICATE: 'GST_CERTIFICATE',
  PAN: 'PAN',
  AADHAAR: 'AADHAAR',
  TRADE_LICENSE: 'TRADE_LICENSE',
  AGREEMENT: 'AGREEMENT',
  OTHER: 'OTHER',
});

export const CUSTOMER_DOCUMENT_SORT_FIELDS = Object.freeze({
  ID: 'id',
  DOCUMENT_TYPE: 'document_type',
  FILE_NAME: 'file_name',
  UPLOADED_AT: 'uploaded_at',
});

