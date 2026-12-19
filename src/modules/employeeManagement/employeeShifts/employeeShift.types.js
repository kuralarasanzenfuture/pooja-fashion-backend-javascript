export const SHIFT_SORT_FIELDS = {
  ID: 'id',
  SHIFT_CODE: 'shift_code',
  SHIFT_NAME: 'shift_name',
  START_TIME: 'start_time',
  END_TIME: 'end_time',
  IS_ACTIVE: 'is_active',
  CREATED_AT: 'created_at',
};

export const DEFAULT_SHIFTS = [
  {
    shift_code: 'MORNING',
    shift_name: 'Morning Shift',
    start_time: '09:00',
    end_time: '17:00',
    break_minutes: 30,
    grace_minutes: 10,
    description: 'Morning retail showroom shift (09:00 - 17:00)',
    is_active: true,
  },
  {
    shift_code: 'EVENING',
    shift_name: 'Evening Shift',
    start_time: '13:00',
    end_time: '21:00',
    break_minutes: 30,
    grace_minutes: 10,
    description: 'Evening peak retail showroom shift (13:00 - 21:00)',
    is_active: true,
  },
  {
    shift_code: 'GENERAL',
    shift_name: 'General Shift',
    start_time: '09:30',
    end_time: '18:30',
    break_minutes: 60,
    grace_minutes: 10,
    description: 'Standard general office and store operations shift (09:30 - 18:30)',
    is_active: true,
  },
];
