export const EMPLOYEE_DOCUMENT_TYPES = [
  'aadhaar',
  'pan',
  'photo',
  'signature',
  'education_certificate',
  'experience_certificate',
  'address_proof',
  'offer_letter',
  'appointment_letter',
  'other',
];

export const EMPLOYEE_DOCUMENT_TYPE_LABELS = {
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
  photo: 'Passport Size Photo',
  signature: 'Employee Signature',
  education_certificate: 'Education Certificate',
  experience_certificate: 'Experience Certificate',
  address_proof: 'Address Proof',
  offer_letter: 'Offer Letter',
  appointment_letter: 'Appointment Letter',
  other: 'Other Document',
};

export const EMPLOYEE_DOCUMENT_TYPE_CATALOG = EMPLOYEE_DOCUMENT_TYPES.map((code) => ({
  code,
  label: EMPLOYEE_DOCUMENT_TYPE_LABELS[code],
}));

export const DOCUMENT_VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'];

export const EMPLOYEE_DOCUMENT_SORT_FIELDS = {
  ID: 'id',
  EMPLOYEE_ID: 'employee_id',
  DOCUMENT_TYPE: 'document_type',
  FILE_NAME: 'file_name',
  VERIFICATION_STATUS: 'verification_status',
  ISSUE_DATE: 'issue_date',
  EXPIRY_DATE: 'expiry_date',
  UPLOADED_AT: 'uploaded_at',
};
