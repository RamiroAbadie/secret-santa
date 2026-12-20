import { test, expect, watchErrors, urlFromWhatsapp, openGift, shot } from './helpers.js';

test('modo rápido de punta a punta', async ({ page, browser }, info) => {
  test.slow();
  const errors = watchErrors(page);
  const tag = info.project.name;
  await page.goto('./');
  await expect(page.locator('.hero-title')).toBeVisible();
  await shot(page, `${tag}-home`);

  await page.getByRole('button', { name: 'Armar rápido' }).click();
  await expect(page).toHaveURL(/#\/sorteo\//);

  await page.locator('[data-f="ev.n"]').fill('Navidad en lo de la abuela');
  await page.locator('[data-f="ev.t"]').fill('21:30');
  await page.locator('[data-f="ev.b"]').fill('20000');
  await page.locator('[data-f="ev.p"]').fill('Quilmes');
  await page.locator('[data-f="ev.m"]').fill('¡Traigan sidra fresca!');
  await page.locator('[data-f="ev.o"]').fill('Rama');

  // pegar varios de una
  await page.locator('#add-name').fill('Ana, Tomi y Juli');
  await page.locator('#add-name').press('Enter');
  await page.locator('#add-name').fill('Fede');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await page.locator('#add-name').fill('ana');
  await page.locator('#add-name').press('Enter');
  await expect(page.locator('.toast')).toContainText('ya estaba');
  await expect(page.locator('.people .person')).toHaveCount(4);

  // pistas para Tomi
  await page.getByRole('button', { name: 'Pistas para Tomi' }).click();
  await page.locator('textarea[data-wish]').fill('Le encanta el mate y los libros de misterio');

  // Ana y Tomi son pareja
  await page.locator('#ex-a').selectOption({ label: 'Ana' });
  await page.locator('#ex-kind').selectOption('both');
  await page.locator('#ex-b').selectOption({ label: 'Tomi' });
  await page.getByRole('button', { name: 'Agregar regla' }).click();
  await expect(page.locator('.rules li')).toHaveText(/Ana ↔ Tomi/);
  await shot(page, `${tag}-editor`);

  // persiste al recargar
  await page.reload();
  await expect(page.locator('[data-f="ev.n"]')).toHaveValue('Navidad en lo de la abuela');
  await expect(page.locator('.people .person')).toHaveCount(4);

  await page.getByRole('button', { name: /Sortear/ }).click();
  await expect(page.locator('.send-list .send-item')).toHaveCount(4, { timeout: 15_000 });
  await expect(page.locator('.send-list')).not.toContainText('Le encanta');
  await shot(page, `${tag}-links`);

  const links = {};
  for (const item of await page.locator('.send-item').all()) {
    const name = (await item.locator('.send-top b').textContent()).trim();
    links[name] = urlFromWhatsapp(await item.locator('a.btn-wa').getAttribute('href'));
    expect(links[name]).toContain('/regalo/#1.');
  }
  // los links no dejan ver nombres
  for (const url of Object.values(links)) {
    for (const n of ['Ana', 'Tomi', 'Juli', 'Fede']) expect(url.includes(n)).toBe(false);
  }

  // marcar como enviado
  await page.locator('[data-sent]').first().check();
  await expect(page.locator('.send-item.sent')).toHaveCount(1);

  // cada uno abre su regalo, en su propio "celu"
  const got = {};
  for (const [name, url] of Object.entries(links)) {
    const ctx = await browser.newContext({ ...info.project.use });
    const p = await ctx.newPage();
    const errs = watchErrors(p);
    got[name] = await openGift(p, url, { drag: name !== 'Juli', screens: name === 'Ana' ? `${tag}-gift` : undefined });
    if (got[name] === 'Tomi') {
      await expect(p.locator('.wishes')).toContainText('mate y los libros');
    }
    await expect(p.locator('#after')).toContainText('Quilmes');
    await expect(p.locator('#after')).toContainText('$');
    await expect(p.locator('#after')).toContainText('sidra fresca');
    await expect(p.locator('#after')).toContainText('Mensaje de Rama, el organizador');
    await expect(p.locator('#after')).not.toContainText('Pronóstico');
    await expect(p.locator('#after')).not.toContainText('Agendar');
    // volver a envolver
    await p.getByRole('button', { name: /Volver a envolver/ }).click();
    await expect(p.locator('#bow')).toBeVisible();
    await expect(p.locator('#inside')).toBeEmpty();
    expect(errs).toEqual([]);
    await ctx.close();
  }

  // es un sorteo válido
  const names = Object.keys(links);
  expect(new Set(Object.values(got)).size).toBe(4);
  for (const n of names) {
    expect(got[n]).not.toBe(n);
    expect(names).toContain(got[n]);
  }
  expect(got.Ana).not.toBe('Tomi');
  expect(got.Tomi).not.toBe('Ana');

  // sigue en "tus sorteos"
  await page.locator('.brand').click();
  await expect(page.locator('#mine li')).toContainText('Navidad en lo de la abuela');
  expect(errors).toEqual([]);
});

test('el "No, no soy yo" no muestra nada', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Armar rápido' }).click();
  await page.locator('#add-name').fill('A, B, C');
  await page.locator('#add-name').press('Enter');
  await page.getByRole('button', { name: /Sortear/ }).click();
  const href = await page.locator('a.btn-wa').first().getAttribute('href');
  await page.goto(urlFromWhatsapp(href));
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await expect(page.locator('#help')).toContainText('cerrá esta página');
  await expect(page.locator('#inside')).toBeEmpty();
});

test('reglas imposibles avisan antes de sortear', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Armar rápido' }).click();
  await page.locator('#add-name').fill('A, B, C');
  await page.locator('#add-name').press('Enter');
  for (const [a, b] of [['A', 'B'], ['A', 'C']]) {
    await page.locator('#ex-a').selectOption({ label: a });
    await page.locator('#ex-kind').selectOption('one');
    await page.locator('#ex-b').selectOption({ label: b });
    await page.getByRole('button', { name: 'Agregar regla' }).click();
  }
  await expect(page.locator('#feasible')).toContainText('A no tiene a quién regalarle');
});

test('link roto avisa que está incompleto', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('regalo/#1.esto-no.es-un-link');
  await expect(page.getByRole('heading', { name: 'Este link está incompleto' })).toBeVisible();
  await page.goto('carta/#nada');
  await expect(page.getByRole('heading', { name: 'Esta invitación está incompleta' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('404 propia', async ({ page }) => {
  const res = await page.goto('no-existe');
  expect(res.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'No encontramos esta página' })).toBeVisible();
});
