// Genera un archivo .ics (calendario) para el intercambio de regalos.

function esc(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

function fold(line) {
  // RFC 5545: líneas de hasta 75 octetos (aproximamos con caracteres)
  const out = [];
  let rest = line;
  while (rest.length > 73) {
    out.push(rest.slice(0, 73));
    rest = ' ' + rest.slice(73);
  }
  out.push(rest);
  return out.join('\r\n');
}

const pad = (n) => String(n).padStart(2, '0');

function stamp(date) {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

/**
 * @param {{d:string, t?:string, n?:string, p?:string, m?:string}} ev
 * @param {{uid:string, description?:string, now?:Date}} opts
 */
export function buildIcs(ev, { uid, description = '', now = new Date() } = {}) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ev.d || '');
  if (!m) return null;
  const [, y, mo, d] = m;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Secret Santa//ES',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${uid}@secret-santa`,
    `DTSTAMP:${stamp(now)}`,
  ];
  const tm = /^(\d{2}):(\d{2})$/.exec(ev.t || '');
  if (tm) {
    const start = `${y}${mo}${d}T${tm[1]}${tm[2]}00`;
    const endDate = new Date(+y, +mo - 1, +d, +tm[1] + 3, +tm[2]);
    const end = `${endDate.getFullYear()}${pad(endDate.getMonth() + 1)}${pad(endDate.getDate())}T${pad(endDate.getHours())}${pad(endDate.getMinutes())}00`;
    lines.push(`DTSTART:${start}`, `DTEND:${end}`);
  } else {
    const next = new Date(+y, +mo - 1, +d + 1);
    lines.push(`DTSTART;VALUE=DATE:${y}${mo}${d}`, `DTEND;VALUE=DATE:${next.getFullYear()}${pad(next.getMonth() + 1)}${pad(next.getDate())}`);
  }
  lines.push(`SUMMARY:${esc('🎁 ' + (ev.n || 'Secret Santa'))}`);
  if (ev.p) lines.push(`LOCATION:${esc(ev.p)}`);
  if (description) lines.push(`DESCRIPTION:${esc(description)}`);
  lines.push(
    'BEGIN:VALARM',
    'TRIGGER:-P2D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc('¿Ya compraste el regalo? 🎅')}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  );
  return lines.map(fold).join('\r\n') + '\r\n';
}
