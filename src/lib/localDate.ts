/**
 * The calendar date where the person is, as YYYY-MM-DD. `toISOString()` alone gives the UTC date,
 * which in India is still yesterday until 5:30 in the morning.
 */
export function localDate(at: Date = new Date()): string {
  const month = String(at.getMonth() + 1).padStart(2, '0');
  const day = String(at.getDate()).padStart(2, '0');
  return `${at.getFullYear()}-${month}-${day}`;
}
