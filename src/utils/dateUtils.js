/**
 * Unified Date and Time utility for Scanify
 * Respects user's configured timezone from profile / localStorage / organisation.
 */

export function getUserTimezone() {
  try {
    return (
      localStorage.getItem('scanify_custom_timezone') ||
      'Asia/Kolkata'
    );
  } catch {
    return 'Asia/Kolkata';
  }
}

/**
 * Robust date parser supporting Date instances, numeric epochs (ms & sec), numeric strings, and ISO strings.
 */
function toDate(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val === 'number') {
    const d = new Date(val);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed);
      const ms = trimmed.length === 10 ? num * 1000 : num;
      const d = new Date(ms);
      return isNaN(d.getTime()) ? null : d;
    }
    const d = new Date(trimmed);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

/**
 * Format a Date or date string to a localized Date string (e.g. 06/10/2026)
 */
export function formatDate(val, options = {}) {
  const d = toDate(val);
  if (!d) return '—';
  try {
    const tz = options.timeZone || getUserTimezone();
    return d.toLocaleDateString('en-GB', {
      timeZone: tz,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      ...options,
    });
  } catch {
    return '—';
  }
}

/**
 * Format a Date or date string to a localized Time string (e.g. 04:54 PM)
 */
export function formatTime(val, options = {}) {
  const d = toDate(val);
  if (!d) return '—';
  try {
    const tz = options.timeZone || getUserTimezone();
    return d.toLocaleTimeString('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      ...options,
    });
  } catch {
    return '—';
  }
}

/**
 * Format a Date or date string to a localized Time string with seconds (e.g. 04:54:30 PM)
 */
export function formatTimeWithSeconds(val, options = {}) {
  const d = toDate(val);
  if (!d) return '—';
  try {
    const tz = options.timeZone || getUserTimezone();
    return d.toLocaleTimeString('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      ...options,
    });
  } catch {
    return '—';
  }
}

/**
 * Format a Date or date string to a localized Date + Time string (e.g. 06/10/2026, 04:54 PM)
 */
export function formatDateTime(val, options = {}) {
  const d = toDate(val);
  if (!d) return '—';
  try {
    const tz = options.timeZone || getUserTimezone();
    return d.toLocaleString('en-IN', {
      timeZone: tz,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      ...options,
    });
  } catch {
    return '—';
  }
}

/**
 * Get current formatted time for dashboard header / clocks
 */
export function getCurrentTime(options = {}) {
  const tz = options.timeZone || getUserTimezone();
  try {
    return new Date().toLocaleTimeString('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      ...options,
    });
  } catch {
    return new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      ...options,
    });
  }
}
