/**
 * "YYYY-MM-DD" of a day in Morocco time (Africa/Casablanca), `offset` days from today. The shop's
 * day: between midnight and 1 a.m. in Morocco, UTC is still on the day before, so never use
 * toISOString() for "today" in forms and lists.
 */
export function moroccoDay(offset = 0, from: Date = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(from)
  if (!offset) return today
  const d = new Date(`${today}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}
