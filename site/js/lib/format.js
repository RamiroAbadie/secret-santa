// Formatos en castellano rioplatense

const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });

export function formatBudget(b) {
  const n = Number(b);
  if (!Number.isFinite(n) || n <= 0) return '';
  return money.format(n).replace(/\s/g, '\u00a0');
}

function parseLocalDate(d) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
  if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +m[3]);
}

export function formatDate(d, t) {
  const date = parseLocalDate(d);
  if (!date) return '';
  let s = date.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  if (t) s += ` a las ${t}`;
  return s;
}

/** "faltan 5 días", "es mañana", "¡es hoy!", o '' si ya pasó o no hay fecha */
export function countdown(d, now = new Date()) {
  const date = parseLocalDate(d);
  if (!date) return '';
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((date - today) / 86400000);
  if (days < 0) return '';
  if (days === 0) return '¡es hoy!';
  if (days === 1) return 'es mañana';
  return `faltan ${days} días`;
}

/** Normaliza un nombre para comparar (sin tildes, minúsculas, espacios simples) */
export function nameKey(name) {
  return String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

export function cleanName(name) {
  return String(name).replace(/\s+/g, ' ').trim().slice(0, 40);
}

/** Separa una lista pegada de un chat: comas, renglones, "y", viñetas, números */
export function splitNames(text) {
  return String(text)
    .split(/[\n,;]+|\s+y\s+/i)
    .map((s) => s.replace(/^\s*(?:[-*•·]|\d+[.)-])\s*/, ''))
    .map(cleanName)
    .filter(Boolean);
}
