// Utilidades para meter datos dentro de un link:
// JSON -> bytes -> (comprimido con deflate) -> base64url

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64u(bytes) {
  let bin = '';
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64u(str) {
  if (typeof str !== 'string' || !/^[A-Za-z0-9_-]*$/.test(str)) throw new Error('base64url inválido');
  const s = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function concat(...parts) {
  const len = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const canCompress = typeof CompressionStream === 'function';

async function pipe(bytes, stream) {
  const res = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await res.arrayBuffer());
}

// Primer byte: 1 = deflate-raw, 0 = sin comprimir (navegadores viejos)
export async function pack(obj) {
  const raw = enc.encode(JSON.stringify(obj));
  if (canCompress) {
    const z = await pipe(raw, new CompressionStream('deflate-raw'));
    if (z.length < raw.length) return concat(Uint8Array.of(1), z);
  }
  return concat(Uint8Array.of(0), raw);
}

export async function unpack(bytes) {
  const flag = bytes[0];
  let body = bytes.subarray(1);
  if (flag === 1) {
    if (typeof DecompressionStream !== 'function') throw new Error('Tu navegador es muy viejo para abrir este link.');
    body = await pipe(body, new DecompressionStream('deflate-raw'));
  } else if (flag !== 0) {
    throw new Error('formato desconocido');
  }
  return JSON.parse(dec.decode(body));
}

export function utf8(str) { return enc.encode(str); }
export function fromUtf8(bytes) { return dec.decode(bytes); }

export function randomBytes(n) {
  return crypto.getRandomValues(new Uint8Array(n));
}

export function randomId(nBytes = 8) {
  return toB64u(randomBytes(nBytes));
}
