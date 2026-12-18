export const PRINT_JOB_STATUSES = [
  'created',
  'validating',
  'queued',
  'submitted',
  'printing',
  'completed',
  'partially_completed',
  'failed',
  'cancelled',
  'reprinted',
];
export const PRINT_TARGETS = ['sheet', 'roll'];
export const PRINT_CHANNELS = ['direct', 'browser', 'pdf'];
export const PRINT_JOB_SORT_FIELDS = [
  'id',
  'job_number',
  'printed_at',
  'total_labels',
  'total_products',
  'status',
  'print_target',
  'created_at',
];
