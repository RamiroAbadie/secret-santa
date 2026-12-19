import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack, toB64u, fromB64u } from '../../site/js/lib/codec.js';
import { sealSimple, openSimple, createIdentity, unlockIdentity, sealFor, openFor, newSharedKey, sealWith, openWith } from '../../site/js/lib/seal.js';
import {
  giftLinkSimple, giftLinkBlind, parseGiftHash, inviteLink, parseInviteHash,
  replyLink, findReplies, openReply,
} from '../../site/js/lib/links.js';

const event = { n: 'Navidad en lo de la abuela', d: '2026-12-24', t: '21:30', p: 'Quilmes', b: 20000, m: '¡No se olviden la sidra!' };

test('base64url ida y vuelta', () => {
  const b = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  assert.deepEqual(fromB64u(toB64u(b)), b);
  assert.match(toB64u(b), /^[A-Za-z0-9_-]+$/);
});

test('pack/unpack con tildes y emojis', async () => {
  const o = { a: 'Ñandú ✨ 🎅', b: [1, 2, 3] };
  assert.deepEqual(await unpack(await pack(o)), o);
});

test('sobre simple: se abre y no deja leer el nombre en la URL', async () => {
  const token = await sealSimple({ r: 'Josefina' });
  assert.equal((await openSimple(token)).r, 'Josefina');
  assert.ok(!token.includes('Josefina'));
  assert.ok(!new TextDecoder().decode(fromB64u(token.split('.')[1])).includes('Josefina'));
});

test('sobre simple adulterado falla', async () => {
  const token = await sealSimple({ r: 'Josefina' });
  const [k, d] = token.split('.');
  const bad = d.slice(0, -2) + (d.endsWith('A') ? 'BB' : 'AA');
  await assert.rejects(() => openSimple(k + '.' + bad));
});

test('identidad a ciegas: sólo la clave correcta abre el sobre', async () => {
  const juli = await createIdentity('Pan Dulce con Frutas');
  const tomi = await createIdentity('otra cosa');
  const sealed = await sealFor(juli.pub, { r: 'Tomi', w: 'libros' });
  assert.deepEqual(await openFor(juli.jwk, sealed), { r: 'Tomi', w: 'libros' });
  await assert.rejects(() => openFor(tomi.jwk, sealed));
});

test('la palabra secreta recupera la clave (sin importar mayúsculas/espacios)', async () => {
  const id = await createIdentity('Pan Dulce con Frutas');
  const sealed = await sealFor(id.pub, { r: 'Caro' });
  const jwk = await unlockIdentity('  pan dulce   con frutas ', id.pub, id.wk);
  assert.equal((await openFor(jwk, sealed)).r, 'Caro');
  await assert.rejects(() => unlockIdentity('pan dulce sin frutas', id.pub, id.wk), /wrong-secret/);
});

test('llave compartida', async () => {
  const k = newSharedKey();
  const sealed = await sealWith(k, { x: 1 });
  assert.deepEqual(await openWith(k, sealed), { x: 1 });
  await assert.rejects(() => openWith(newSharedKey(), sealed));
});

test('link de regalo rápido de punta a punta', async () => {
  const url = await giftLinkSimple({ sid: 'abc', event, giver: 'Juli', receiver: 'Tomi', wish: 'medias' });
  const hash = new URL(url).hash;
  assert.ok(url.includes('/regalo/#1.'));
  assert.ok(!url.includes('Tomi') && !url.includes('Juli'));
  const d = await parseGiftHash(hash);
  assert.equal(d.mode, 'simple');
  assert.equal(d.g, 'Juli');
  assert.equal(d.r, 'Tomi');
  assert.equal(d.w, 'medias');
  assert.equal(d.e.n, event.n);
  assert.equal(d.e.b, 20000);
});

test('link de regalo a ciegas de punta a punta', async () => {
  const id = await createIdentity('milanesa napolitana');
  const url = await giftLinkBlind({ sid: 'abc', event, giver: 'Juli', pub: id.pub, wk: id.wk, receiver: 'Tomi', wish: 'un mate' });
  const d = await parseGiftHash(new URL(url).hash);
  assert.equal(d.mode, 'blind');
  assert.equal(d.g, 'Juli');
  assert.equal(d.r, undefined, 'el destinatario no se ve sin la clave');
  const jwk = await unlockIdentity('milanesa napolitana', d.k, d.wk);
  const inner = await openFor(jwk, d);
  assert.equal(inner.r, 'Tomi');
  assert.equal(inner.w, 'un mate');
  assert.ok(url.length < 2000, `link muy largo: ${url.length}`);
});

test('invitación y respuesta al buzón', async () => {
  const key = newSharedKey();
  const inv = await inviteLink({ sid: 'S1', key, event: { ...event, o: 'Rama' }, phone: '5491122334455' });
  const parsed = await parseInviteHash(new URL(inv).hash);
  assert.equal(parsed.s, 'S1');
  assert.equal(parsed.e.o, 'Rama');
  assert.equal(parsed.ph, '5491122334455');

  const id = await createIdentity('secreto');
  const rep = await replyLink({ sid: 'S1', key, name: 'Caro', wish: 'plantas', pub: id.pub, wk: id.wk });
  const chat = `[19/12 20:01] Caro: 📮 Mi carta: ${rep}\n[19/12 20:02] Fede: hola ${rep.replace('Caro', '')}`;
  const found = findReplies(chat);
  assert.equal(found.length, 2);
  assert.equal(found[0].sid, 'S1');
  const r = await openReply(key, found[0].data);
  assert.equal(r.name, 'Caro');
  assert.equal(r.wish, 'plantas');
  assert.equal(r.pub, id.pub);
});
