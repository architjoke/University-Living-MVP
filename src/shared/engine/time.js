/** Time helpers. All timestamps are epoch milliseconds; display is India Standard Time. */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
const IST_OFFSET = 5.5 * HOUR;

/** Parse 'YYYY-MM-DDTHH:mm' as IST wall-clock time. */
export function ist(local) {
  return Date.parse(`${local}:00+05:30`);
}

/** Hour of day (0-23) in IST. */
export function istHour(ts) {
  return new Date(ts + IST_OFFSET).getUTCHours();
}

/** Next 09:00 IST at or after ts. */
export function nextIstMorning(ts, hour = 9) {
  const d = new Date(ts + IST_OFFSET);
  let target = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hour) - IST_OFFSET;
  if (target <= ts) target += DAY;
  return target;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatIST(ts, { withYear = true } = {}) {
  if (ts == null) return '—';
  const d = new Date(ts + IST_OFFSET);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const date = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${withYear ? ` ${d.getUTCFullYear()}` : ''}`;
  return `${date}, ${hh}:${mm}`;
}

export function formatDate(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Human duration such as "4 min", "2 h 10 min", "3 days". */
export function formatDuration(ms) {
  const abs = Math.abs(ms);
  if (abs < HOUR) return `${Math.max(1, Math.round(abs / MINUTE))} min`;
  if (abs < DAY) {
    const h = Math.floor(abs / HOUR);
    const m = Math.round((abs % HOUR) / MINUTE);
    return m ? `${h} h ${m} min` : `${h} h`;
  }
  const days = Math.round(abs / DAY);
  return `${days} day${days === 1 ? '' : 's'}`;
}

/** Move-in date (ISO yyyy-mm-dd, IST midnight) to epoch ms. */
export function moveInTs(isoDate) {
  return Date.parse(`${isoDate}T00:00:00+05:30`);
}
