// Armado y lectura de los tres tipos de link. Todo va después del "#",
// que el navegador nunca le manda al servidor.
//
//   regalo/#1.<llave>.<datos>   sobre del modo rápido
//   regalo/#2.<datos>           sobre del modo a ciegas
//   carta/#<llave>.<datos>      invitación a escribir la carta (modo a ciegas)
//   #buzon.<sorteo>.<datos>     respuesta de un participante al organizador

import { pack, unpack, toB64u, fromB64u } from './codec.js';
import { sealSimple, openSimple, sealFor, sealWith, openWith } from './seal.js';

export const ROOT = new URL('../../', import.meta.url);

export function rootUrl(path = '') {
  return new URL(path, ROOT).href;
}

// Datos del evento en formato compacto: n nombre, d fecha, t hora, p lugar,
// b presupuesto, m mensaje del organizador, o nombre del organizador.
export function compactEvent(ev) {
  const out = {};
  for (const k of ['n', 'd', 't', 'p', 'b', 'm', 'o']) {
    if (ev[k] !== undefined && ev[k] !== '' && ev[k] !== null) out[k] = ev[k];
  }
  return out;
}

// ---------- Regalo ----------

/** Modo rápido: todo cifrado, con la llave en el mismo link. */
export async function giftLinkSimple({ sid, event, giver, receiver, wish }) {
  const token = await sealSimple({ v: 1, s: sid, e: compactEvent(event), g: giver, r: receiver, w: wish || '' });
  return rootUrl('regalo/') + '#1.' + token;
}

/** Modo a ciegas: el destinatario va cifrado para la clave pública de quien regala. */
export async function giftLinkBlind({ sid, event, giver, pub, wk, receiver, wish }) {
  const sealed = await sealFor(pub, { r: receiver, w: wish || '' });
  const data = await pack({ v: 2, s: sid, e: compactEvent(event), g: giver, k: pub, wk, ...sealed });
  return rootUrl('regalo/') + '#2.' + toB64u(data);
}

/**
 * Lee el hash de la página del regalo.
 * Devuelve { mode: 'simple', s, e, g, r, w } o { mode: 'blind', s, e, g, k, wk, epk, c }.
 */
export async function parseGiftHash(hash) {
  const h = decodeURIComponent((hash || '').replace(/^#/, '')).trim();
  if (h.startsWith('1.')) {
    const d = await openSimple(h.slice(2));
    return { mode: 'simple', ...d };
  }
  if (h.startsWith('2.')) {
    const d = await unpack(fromB64u(h.slice(2)));
    if (!d.k || !d.wk || !d.epk || !d.c) throw new Error('link incompleto');
    return { mode: 'blind', ...d };
  }
  throw new Error('link desconocido');
}

// ---------- Invitación (carta a Papá Noel) ----------

export async function inviteLink({ sid, key, event, phone }) {
  const data = await sealWith(key, { v: 1, s: sid, e: compactEvent(event), ph: phone || '' });
  return rootUrl('carta/') + '#' + key + '.' + data;
}

export async function parseInviteHash(hash) {
  const h = decodeURIComponent((hash || '').replace(/^#/, '')).trim();
  const [key, data] = h.split('.');
  if (!key || !data) throw new Error('link incompleto');
  const d = await openWith(key, data);
  return { key, ...d };
}

// ---------- Respuesta al buzón del organizador ----------

export async function replyLink({ sid, key, name, wish, pub, wk }) {
  const data = await sealWith(key, { v: 1, n: name, w: wish || '', k: pub, wk });
  return rootUrl('') + '#buzon.' + sid + '.' + data;
}

const REPLY_RE = /#buzon\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)/g;

/** Encuentra todas las respuestas pegadas en un texto (p. ej. copiado de WhatsApp). */
export function findReplies(text) {
  const out = [];
  for (const m of String(text).matchAll(REPLY_RE)) out.push({ sid: m[1], data: m[2] });
  return out;
}

export async function openReply(key, data) {
  const d = await openWith(key, data);
  if (!d.n || !d.k || !d.wk) throw new Error('respuesta incompleta');
  return { name: d.n, wish: d.w || '', pub: d.k, wk: d.wk };
}

// ---------- WhatsApp ----------

export function whatsappUrl(text, phone = '') {
  const digits = String(phone).replace(/\D/g, '');
  return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text);
}
