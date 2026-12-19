import { test, expect } from '@playwright/test';
import { watchErrors, urlFromWhatsapp, openGift, shot } from './helpers.js';

const PEOPLE = [
  { name: 'Caro', wish: 'Plantas y macetas lindas', secret: 'Pan dulce con frutas' },
  { name: 'Nico', wish: '', secret: 'milanesa napolitana' },
  { name: 'Sofi', wish: 'Libros de Mariana Enriquez', secret: 'garrapiñada' },
];

test('modo a ciegas de punta a punta', async ({ page: elf, browser }, info) => {
  // Cifrar con palabra secreta es lento a propósito (y más en navegadores emulados)
  test.setTimeout(600_000);
  const tag = info.project.name;
  const errors = watchErrors(elf);

  // El elfo arma el sorteo
  await elf.goto('./');
  await elf.getByRole('button', { name: 'Armar a ciegas' }).click();
  await elf.locator('[data-f="ev.n"]').fill('Brindis de la oficina');
  await elf.locator('[data-f="ev.b"]').fill('15000');
  await elf.locator('[data-f="ev.o"]').fill('Rama');
  await elf.locator('[data-f="ev.o"]').blur();
  await elf.locator('[data-f="phone"]').fill('54 9 11 2233 4455');
  await elf.locator('[data-f="phone"]').blur();
  await expect(elf.locator('#invite-url')).toContainText('/carta/#');
  await expect(elf.locator('#invite-wa')).toHaveAttribute('href', /wa\.me\/\?text=/);
  const inviteUrl = (await elf.locator('#invite-url').textContent()).trim();
  await shot(elf, `${tag}-ciegas-invite`);

  // Cada uno escribe su carta en su celu
  const ctxs = {};
  const replies = [];
  for (const p of PEOPLE) {
    const ctx = await browser.newContext({ ...info.project.use });
    ctxs[p.name] = ctx;
    const page = await ctx.newPage();
    const errs = watchErrors(page);
    await page.goto(inviteUrl);
    await expect(page.locator('.lead')).toContainText('Rama te invitó');
    await page.locator('#name').fill(p.name);
    await page.locator('#wish').fill(p.wish);
    await page.locator('#secret').fill(p.secret);
    if (p.name === 'Caro') await shot(page, `${tag}-carta`);
    await page.getByRole('button', { name: /Cerrar el sobre/ }).click();
    const wa = page.locator('a.btn-wa');
    await expect(wa).toBeVisible({ timeout: 15_000 });
    const href = await wa.getAttribute('href');
    expect(href).toContain('wa.me/5491122334455');
    replies.push(urlFromWhatsapp(href));
    if (p.name === 'Caro') await shot(page, `${tag}-carta-done`);
    expect(errs).toEqual([]);
  }

  // El elfo recibe las dos primeras tocando el link, y la tercera pegando el chat
  for (const r of replies.slice(0, 2)) {
    await elf.goto(r);
    await expect(elf.locator('.toast')).toContainText('Llegó la carta');
  }
  await expect(elf.locator('.people .person')).toHaveCount(2);
  await elf.locator('details.paste summary').click();
  await elf.locator('#paste-replies').fill(`[20:01] Sofi: 📮 Acá va mi carta ${replies[2]}\n[20:02] Caro: y la mía de nuevo ${replies[0]}`);
  await elf.getByRole('button', { name: 'Meter en el buzón' }).click();
  await expect(elf.locator('.toast')).toContainText('1 carta nueva');
  await expect(elf.locator('.people .person')).toHaveCount(3);

  // El elfo también juega: escribe su carta desde su celu
  await elf.locator('#invite-self').click();
  await elf.locator('#name').fill('Rama');
  await elf.locator('#secret').fill('soy el elfo');
  await elf.getByRole('button', { name: /Cerrar el sobre/ }).click();
  await expect(elf.locator('.callout.ok')).toContainText('ya cayó en el buzón');
  await elf.getByRole('link', { name: 'Volver al sorteo' }).click();
  await expect(elf.locator('.people .person')).toHaveCount(4);
  await shot(elf, `${tag}-ciegas-buzon`);

  await elf.getByRole('button', { name: /Sortear/ }).click();
  await expect(elf.locator('.send-item')).toHaveCount(4, { timeout: 20_000 });
  const links = {};
  for (const item of await elf.locator('.send-item').all()) {
    const name = (await item.locator('.send-top b').textContent()).trim();
    links[name] = urlFromWhatsapp(await item.locator('a.btn-wa').getAttribute('href'));
    expect(links[name]).toContain('/regalo/#2.');
  }

  const got = {};
  // Caro abre en su mismo celu: no le pide la palabra
  {
    const p = await ctxs.Caro.newPage();
    got.Caro = await openGift(p, links.Caro, { screens: `${tag}-ciegas-gift` });
  }
  // Nico abre en otro celu: le pide la palabra (y se equivoca una vez)
  {
    const ctx = await browser.newContext({ ...info.project.use });
    const p = await ctx.newPage();
    got.Nico = await openGift(p, links.Nico, { secret: ['milanesa', 'MILANESA Napolitana'], screens: `${tag}-ciegas-secret` });
    await ctx.close();
  }
  // El elfo intenta espiar el regalo de Sofi: necesita su palabra y no la tiene
  {
    await elf.goto(links.Sofi);
    await elf.getByRole('button', { name: 'Sí, soy yo' }).click();
    await expect(elf.locator('#secret')).toBeVisible();
    await elf.locator('#secret').fill('soy el elfo');
    await elf.getByRole('button', { name: /Abrir el candado/ }).click();
    await expect(elf.locator('#secret-msg')).toContainText('Esa no es');
    await expect(elf.locator('#inside')).toBeEmpty();
  }
  // Sofi sí puede
  got.Sofi = await openGift(await ctxs.Sofi.newPage(), links.Sofi);
  // El elfo abre el suyo (tiene su clave en este navegador)
  got.Rama = await openGift(elf, links.Rama);

  const names = Object.keys(links);
  expect(new Set(Object.values(got)).size).toBe(4);
  for (const n of names) expect(got[n]).not.toBe(n);

  for (const ctx of Object.values(ctxs)) await ctx.close();
  expect(errors).toEqual([]);
});

test('una carta abierta en otro navegador explica que es para el elfo', async ({ page, browser }, info) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Armar a ciegas' }).click();
  await expect(page.locator('#invite-url')).toContainText('/carta/#');
  const inviteUrl = (await page.locator('#invite-url').textContent()).trim();

  const ctx = await browser.newContext({ ...info.project.use });
  const p = await ctx.newPage();
  await p.goto(inviteUrl);
  await p.locator('#name').fill('Lu');
  await p.locator('#secret').fill('secreto123');
  await p.getByRole('button', { name: /Cerrar el sobre/ }).click();
  const reply = urlFromWhatsapp(await p.locator('a.btn-wa').getAttribute('href'));
  // si alguien que no es el elfo abre la respuesta:
  await p.goto(reply);
  await expect(p.getByRole('heading', { name: 'Esta carta es para el elfo' })).toBeVisible();
  // al volver a la invitación, recuerda que ya escribió
  await p.goto(inviteUrl);
  await expect(p.getByRole('heading', { name: '¡Ya escribiste tu carta!' })).toBeVisible();
  await ctx.close();
});
