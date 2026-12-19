// Todo lo criptográfico vive acá. Usa sólo WebCrypto (viene en el navegador).
//
// Hay dos tipos de "sobre":
//
//  1) Sobre simple (modo rápido): el contenido va cifrado con AES-GCM y la
//     llave viaja en el mismo link. No protege del que tiene el link (para eso
//     está el link), pero hace que el contenido no se pueda leer mirando la URL.
//
//  2) Sobre a ciegas: cada participante genera un par de claves ECDH P-256 en
//     su celu. El organizador sólo recibe la clave pública y cifra el sobre
//     para esa clave, así que no puede abrirlo. La clave privada se guarda en
//     el navegador del participante y, además, envuelta con su palabra secreta
//     (PBKDF2 + AES-GCM) para poder recuperarla desde otro dispositivo.

import { pack, unpack, toB64u, fromB64u, concat, randomBytes, utf8 } from './codec.js';

const subtle = globalThis.crypto.subtle;
const IV_LEN = 12;
export const PBKDF2_ITERATIONS = 400000;
const HKDF_INFO = utf8('secret-santa/sobre/v1');

// ---------- AES-GCM básico ----------

async function aesKey(raw, usages = ['encrypt', 'decrypt']) {
  return subtle.importKey('raw', raw, 'AES-GCM', false, usages);
}

export async function aesEncrypt(key, bytes) {
  const iv = randomBytes(IV_LEN);
  const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  return concat(iv, ct);
}

export async function aesDecrypt(key, data) {
  const iv = data.subarray(0, IV_LEN);
  const ct = data.subarray(IV_LEN);
  return new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv }, key, ct));
}

// ---------- Sobre simple: "<llave>.<datos>" ----------

export async function sealSimple(obj) {
  const raw = randomBytes(16);
  const data = await aesEncrypt(await aesKey(raw), await pack(obj));
  return toB64u(raw) + '.' + toB64u(data);
}

export async function openSimple(token) {
  const [k, d] = token.split('.');
  if (!k || !d) throw new Error('link incompleto');
  return unpack(await aesDecrypt(await aesKey(fromB64u(k)), fromB64u(d)));
}

// Cifrado con una llave compartida ya conocida (para invitaciones/respuestas)
export function newSharedKey() { return toB64u(randomBytes(16)); }

export async function sealWith(keyB64, obj) {
  return toB64u(await aesEncrypt(await aesKey(fromB64u(keyB64)), await pack(obj)));
}

export async function openWith(keyB64, dataB64) {
  return unpack(await aesDecrypt(await aesKey(fromB64u(keyB64)), fromB64u(dataB64)));
}

// ---------- Identidad del participante (modo a ciegas) ----------

export function normalizeSecret(secret) {
  return secret.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
}

async function secretKey(secret, salt) {
  const base = await subtle.importKey('raw', utf8(normalizeSecret(secret)), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/**
 * Crea un par de claves y devuelve:
 *  - pub: clave pública (base64url, 65 bytes sin comprimir)
 *  - wk: { s: sal, d: "d" de la clave privada cifrado con la palabra secreta }
 *  - jwk: clave privada para guardar en este navegador
 */
export async function createIdentity(secret) {
  const pair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pubRaw = new Uint8Array(await subtle.exportKey('raw', pair.publicKey));
  const jwk = await subtle.exportKey('jwk', pair.privateKey);
  const salt = randomBytes(16);
  const wrapped = await aesEncrypt(await secretKey(secret, salt), fromB64u(jwk.d));
  return {
    pub: toB64u(pubRaw),
    wk: { s: toB64u(salt), d: toB64u(wrapped) },
    jwk: { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d },
  };
}

function jwkFromPub(pubB64) {
  const raw = fromB64u(pubB64);
  if (raw.length !== 65 || raw[0] !== 4) throw new Error('clave pública inválida');
  return { kty: 'EC', crv: 'P-256', x: toB64u(raw.subarray(1, 33)), y: toB64u(raw.subarray(33)) };
}

/** Recupera la clave privada con la palabra secreta. Tira error si la palabra no es. */
export async function unlockIdentity(secret, pubB64, wk) {
  let d;
  try {
    d = await aesDecrypt(await secretKey(secret, fromB64u(wk.s)), fromB64u(wk.d));
  } catch {
    throw new Error('wrong-secret');
  }
  return { ...jwkFromPub(pubB64), d: toB64u(d) };
}

async function importPrivate(jwk) {
  return subtle.importKey('jwk', { ...jwk, ext: true }, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
}

async function importPublic(pubB64) {
  return subtle.importKey('raw', fromB64u(pubB64), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
}

async function sharedAesKey(privateKey, publicKey, salt) {
  const bits = await subtle.deriveBits({ name: 'ECDH', public: publicKey }, privateKey, 256);
  const hk = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: HKDF_INFO },
    hk,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Cifra obj para el dueño de pubB64. Devuelve { epk, c } en base64url. */
export async function sealFor(pubB64, obj) {
  const eph = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const epkRaw = new Uint8Array(await subtle.exportKey('raw', eph.publicKey));
  const key = await sharedAesKey(eph.privateKey, await importPublic(pubB64), epkRaw);
  const c = await aesEncrypt(key, await pack(obj));
  return { epk: toB64u(epkRaw), c: toB64u(c) };
}

/** Abre un sobre a ciegas con la clave privada (jwk). */
export async function openFor(jwk, { epk, c }) {
  const epkRaw = fromB64u(epk);
  const key = await sharedAesKey(await importPrivate(jwk), await importPublic(epk), epkRaw);
  return unpack(await aesDecrypt(key, fromB64u(c)));
}

/** Identificador corto de una clave pública, para encontrarla en localStorage. */
export function keyId(pubB64) {
  return pubB64.slice(1, 17);
}
