// Guardado local (sólo en este navegador). No hay servidor.

const SORTEOS = 'ss:sorteos:v1';
const KEYS = 'ss:keys:v1';
const CARTAS = 'ss:cartas:v1';

function read(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// ---------- Sorteos del organizador ----------

export function listSorteos() {
  return Object.values(read(SORTEOS, {})).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function getSorteo(id) {
  return read(SORTEOS, {})[id] || null;
}

export function saveSorteo(s) {
  const all = read(SORTEOS, {});
  s.updatedAt = Date.now();
  all[s.id] = s;
  return write(SORTEOS, all);
}

export function deleteSorteo(id) {
  const all = read(SORTEOS, {});
  delete all[id];
  write(SORTEOS, all);
}

// ---------- Claves privadas de los participantes (modo a ciegas) ----------

export function saveKey(kid, jwk) {
  const all = read(KEYS, {});
  all[kid] = jwk;
  write(KEYS, all);
}

export function getKey(kid) {
  return read(KEYS, {})[kid] || null;
}

// ---------- Cartas ya escritas (para reenviarlas) ----------

export function saveCarta(sid, data) {
  const all = read(CARTAS, {});
  all[sid] = data;
  write(CARTAS, all);
}

export function getCarta(sid) {
  return read(CARTAS, {})[sid] || null;
}

export function storageAvailable() {
  try {
    localStorage.setItem('ss:test', '1');
    localStorage.removeItem('ss:test');
    return true;
  } catch {
    return false;
  }
}
