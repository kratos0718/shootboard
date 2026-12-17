export const STATUSES = ['enquiry', 'confirmed', 'shot', 'editing', 'delivered', 'cancelled'];

export const STATUS_LABELS = {
  enquiry: 'Enquiry',
  confirmed: 'Confirmed',
  shot: 'Shot',
  editing: 'Editing',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

// Button text for moving a booking to each status
export const ACTION_LABELS = {
  confirmed: 'Confirm booking',
  shot: 'Mark as shot',
  editing: 'Start editing',
  delivered: 'Mark as delivered',
  cancelled: 'Cancel booking',
};

export const EVENT_LABELS = {
  wedding: 'Wedding',
  pre_wedding: 'Pre-wedding',
  engagement: 'Engagement',
  birthday: 'Birthday',
  corporate: 'Corporate',
  other: 'Other',
};

export const SLOT_LABELS = { morning: 'Morning', evening: 'Evening', full_day: 'Full day' };

export const ROLE_LABELS = { photographer: 'Photographer', videographer: 'Videographer', assistant: 'Assistant' };

// Event dates arrive as midnight UTC ("2026-12-20T00:00:00.000Z"). Formatting
// them in UTC keeps the same calendar day in every browser time zone.
export function formatDay(iso) {
  return new Date(iso).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDateTime(iso) {
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

// "2026-12-20T00:00:00.000Z" -> "2026-12-20", the value a date input expects
export function toInputDay(iso) {
  return iso.slice(0, 10);
}
