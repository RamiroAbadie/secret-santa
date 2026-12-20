import { test as base, expect } from '@playwright/test';

/** Igual que el test de Playwright, pero sin el aviso de la guía de la primera visita. */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => localStorage.setItem('ss:guia:visto:v1', '1'));
    await use(page);
  },
});
export { expect };

/** Junta los errores de consola y de página (incluye violaciones de CSP). */
export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  return errors;
}

/** Saca la URL que va adentro del texto de un link de WhatsApp. */
export function urlFromWhatsapp(href) {
  const text = new URL(href).searchParams.get('text');
  const m = /(https?:\/\/\S+)/.exec(text);
  return m[1];
}

export async function shot(page, name) {
  if (!process.env.SCREENSHOTS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true });
}

/** Abre un regalo de punta a punta: "¿Sos vos?" → moño → papel. Devuelve el nombre de adentro. */
export async function openGift(page, url, { secret, drag = true, screens } = {}) {
  await page.goto(url);
  await expect(page.locator('.gift-tag')).toBeVisible();
  if (screens) await shot(page, screens + '-1-gate');
  await page.getByRole('button', { name: 'Sí, soy yo' }).click();

  if (secret !== undefined) {
    const input = page.locator('#secret');
    await expect(input).toBeVisible();
    if (screens) await shot(page, screens + '-2-secret');
    for (const s of [].concat(secret)) {
      await input.fill(s);
      await page.getByRole('button', { name: /Abrir el candado/ }).click();
      if (s !== [].concat(secret).at(-1)) {
        await expect(page.locator('#secret-msg')).toContainText('Esa no es');
      }
    }
  }

  const bow = page.locator('#bow');
  await expect(bow).toBeVisible();
  if (screens) await shot(page, screens + '-3-bow');
  if (drag) {
    const box = await bow.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 10, y + 140, { steps: 12 });
    await page.mouse.up();
  } else {
    await bow.click();
    await expect(page.locator('#help')).toContainText('Casi');
    await bow.click();
  }
  await expect(page.locator('#bow')).toHaveCount(0);

  // romper el papel
  await expect(page.locator('.strip').first()).toBeVisible();
  if (screens) await shot(page, screens + '-4-paper');
  if (drag) {
    const paper = await page.locator('#paper').boundingBox();
    const y = paper.y + paper.height * 0.3;
    await page.mouse.move(paper.x + 4, y);
    await page.mouse.down();
    await page.mouse.move(paper.x + paper.width - 4, y + 30, { steps: 24 });
    await page.mouse.up();
  } else {
    const until = Date.now() + 30_000;
    while (Date.now() < until && !(await page.locator('#after .facts').count())) {
      await page.locator('#rip').click({ timeout: 5000 }).catch(() => {});
    }
  }
  await expect(page.locator('#after .facts')).toBeVisible();
  await page.waitForTimeout(900);
  if (screens) await shot(page, screens + '-5-revealed');
  return (await page.locator('#inside .who').textContent()).trim();
}
