const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Událost v poslední den platnosti s upozorněním 3 dny předem v 9:00. Kód slevy do kalendáře nedáváme. */
export function reminderIcs(id: string, day: string, title: string, now = new Date()): string {
  const compact = (iso: string) => iso.replace(/[-:]|\.\d{3}/g, "");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kosik//CS", "BEGIN:VEVENT", `UID:${id}@kosik`, `DTSTAMP:${compact(now.toISOString())}`,
    `DTSTART;VALUE=DATE:${compact(day)}`, `SUMMARY:${escape(title)}`, "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escape(title)}`, "TRIGGER:-P2DT15H", "END:VALARM", "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
