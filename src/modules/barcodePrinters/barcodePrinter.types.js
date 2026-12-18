export const PRINTER_CONNECTION_TYPES = ['USB', 'LAN', 'WIFI', 'WINDOWS_QUEUE', 'VIRTUAL', 'UNKNOWN'];
export const PRINTER_COMMAND_LANGUAGES = ['AUTO', 'TSPL', 'ZPL', 'ESCPOS', 'GDI_A4', 'RAW', 'UNSUPPORTED'];
export const PRINTER_PAPER_MODES = ['roll', 'sheet'];
export const PRINTER_ORIENTATIONS = ['portrait', 'landscape'];
export const PRINTER_DPI_VALUES = [150, 203, 300, 600];
export const PRINTER_SORT_FIELDS = [
  'id',
  'printer_code',
  'printer_name',
  'connection_type',
  'command_language',
  'is_default',
  'is_active',
  'last_seen_at',
  'created_at',
];
