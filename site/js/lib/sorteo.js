// Modelo de un sorteo (lo que guarda el organizador en su navegador).

import { randomId } from './codec.js';
import { newSharedKey } from './seal.js';
import { nameKey, cleanName } from './format.js';

export function nextChristmasEve(now = new Date()) {
  const y = now.getFullYear();
  const eve = new Date(y, 11, 24);
  const target = now <= eve ? y : y + 1;
  return `${target}-12-24`;
}

export function createSorteo(mode) {
  return {
    id: randomId(6),
    mode, // 'rapido' | 'ciegas'
    createdAt: Date.now(),
    ev: { n: '', d: nextChristmasEve(), t: '', p: '', b: '', m: '', o: '' },
    phone: '',
    key: mode === 'ciegas' ? newSharedKey() : null,
    people: [],
    ex: [], // { a, b, both }
    opt: { noMutual: true, singleLoop: false },
    drawnAt: null,
    links: {},
    sent: {},
  };
}

export function findPerson(s, name) {
  const k = nameKey(name);
  return s.people.find((p) => nameKey(p.name) === k);
}

/** Agrega gente por nombre. Devuelve { added, repeated }. */
export function addPeople(s, names) {
  const added = [];
  const repeated = [];
  for (const raw of names) {
    const name = cleanName(raw);
    if (!name) continue;
    if (findPerson(s, name)) { repeated.push(name); continue; }
    s.people.push({ id: randomId(4), name, wish: '' });
    added.push(name);
  }
  return { added, repeated };
}

export function removePerson(s, id) {
  s.people = s.people.filter((p) => p.id !== id);
  s.ex = s.ex.filter((e) => e.a !== id && e.b !== id);
}

/** Exclusiones como pares from→to para el algoritmo del sorteo. */
export function expandExclusions(s) {
  const out = [];
  for (const e of s.ex) {
    out.push({ from: e.a, to: e.b });
    if (e.both) out.push({ from: e.b, to: e.a });
  }
  return out;
}

/**
 * Mete una carta (respuesta del modo a ciegas) en el buzón.
 * Devuelve 'new' | 'updated' | 'same' | 'late'.
 */
export function addReply(s, r) {
  if (s.drawnAt) return 'late';
  const name = cleanName(r.name);
  const existing = findPerson(s, name);
  if (existing) {
    if (existing.pub === r.pub && existing.wish === r.wish) return 'same';
    Object.assign(existing, { name, wish: r.wish, pub: r.pub, wk: r.wk });
    return 'updated';
  }
  s.people.push({ id: randomId(4), name, wish: r.wish, pub: r.pub, wk: r.wk });
  return 'new';
}
