// Las estadísticas (GoatCounter) cuentan visitas y eventos, pero nunca mandan
// nombres, lugares, el nombre del sorteo ni nada de lo que va en el link.
import { test, expect, openGift, urlFromWhatsapp } from './helpers.js';

const GC = 'https://elboligoma.goatcounter.com';
const TITLES = ['Inicio', 'Regalo', 'Carta', 'sorteo-creado-rapido', 'sorteo-hecho-rapido', 'regalo-abierto'];

async function spy(ctx, hits) {
  await ctx.addInitScript(() => localStorage.setItem('ss:stats:forzar', '1'));
  await ctx.route(GC + '/**', (route) => {
    hits.push(new URL(route.request().url()));
    return route.fulfill({ status: 204 });
  });
}

test('las estadísticas no mandan nombres ni nada del sorteo', async ({ page, browser }, info) => {
  test.skip(info.project.name === 'iphone', 'WebKit no deja interceptar sendBeacon');
  test.slow();
  const hits = [];
  await spy(page.context(), hits);

  await page.goto('./');
  await page.getByRole('button', { name: 'Armar rápido' }).click();
  await page.locator('[data-f="ev.n"]').fill('Cumple de Tomi');
  await page.locator('[data-f="ev.p"]').fill('Quilmes');
  await page.locator('[data-f="ev.o"]').fill('Rama');
  await page.locator('#add-name').fill('Ana, Tomi, Juli');
  await page.locator('#add-name').press('Enter');
  await page.getByRole('button', { name: /Sortear/ }).click();
  const link = urlFromWhatsapp(await page.locator('a.btn-wa').first().getAttribute('href'));

  const ctx = await browser.newContext({ ...info.project.use });
  await spy(ctx, hits);
  const p = await ctx.newPage();
  await openGift(p, link);

  const paths = () => hits.map((h) => h.searchParams.get('p'));
  await expect.poll(paths).toEqual(expect.arrayContaining([
    '/secret-santa/', 'sorteo-creado-rapido', 'sorteo-hecho-rapido', '/secret-santa/regalo/', 'regalo-abierto',
  ]));

  const token = link.split('#')[1];
  for (const h of hits) {
    const sent = decodeURIComponent(h.search);
    for (const secret of ['Ana', 'Tomi', 'Juli', 'Quilmes', 'Rama', 'Cumple', token.slice(2, 30)]) {
      expect(sent, `se filtró «${secret}» en ${sent}`).not.toContain(secret);
    }
    expect(TITLES).toContain(h.searchParams.get('t'));
    // de dónde vino: a lo sumo el sitio, nunca la dirección completa
    expect(h.searchParams.get('r') || '').toMatch(/^(https?:\/\/[^/]+)?$/);
  }
  await ctx.close();
});
