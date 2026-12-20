// La guía paso a paso: se ofrece en la primera visita, arma un sorteo de prueba
// y recorre todo hasta abrir un regalo. Se puede pausar, cerrar y retomar.
import { test, expect } from '@playwright/test';
import { watchErrors, shot } from './helpers.js';

const card = (page) => page.locator('.guia-card');
const btn = (page, name) => card(page).getByRole('button', { name, exact: true });

test('la guía recorre todo con un sorteo de prueba', async ({ page }, info) => {
  test.slow();
  const errors = watchErrors(page);
  const tag = info.project.name;
  await page.goto('./');

  // Primera visita: la ofrece sola
  await expect(card(page)).toContainText('¿Primera vez?');
  await shot(page, `${tag}-guia-0-oferta`);
  await btn(page, 'Empezar la guía').click();

  await expect(card(page)).toContainText('Dos maneras de armarlo');
  await shot(page, `${tag}-guia-1-modos`);
  await btn(page, 'Armar el de prueba').click();

  await expect(page).toHaveURL(/#\/sorteo\//);
  await expect(card(page)).toContainText('Los datos del intercambio');
  await expect(page.locator('[data-f="ev.n"]')).toHaveValue('Sorteo de prueba');
  await expect(page.locator('.editor-head .pill')).toContainText('Prueba');
  await shot(page, `${tag}-guia-2-evento`);
  await btn(page, 'Siguiente').click();

  // Espera a que haya 3 personas; "Cargalos por mí" lo hace y sigue solo
  await expect(card(page)).toContainText('¿Quiénes participan?');
  await expect(card(page)).toContainText('Te espero');
  await shot(page, `${tag}-guia-3-personas`);
  await btn(page, 'Cargalos por mí').click();
  await expect(page.locator('.people .person')).toHaveCount(4);

  await expect(card(page)).toContainText('Pistas para quien regala');
  await shot(page, `${tag}-guia-4-pistas`);
  // Atrás y adelante
  await btn(page, 'Atrás').click();
  await expect(card(page)).toContainText('¿Quiénes participan?');
  await btn(page, 'Siguiente').click();
  await btn(page, 'Siguiente').click();

  await expect(card(page)).toContainText('Reglas');
  await btn(page, 'Probá con Ana ↔ Beto').click();
  await expect(page.locator('.rules li')).toHaveText(/Ana ↔ Beto/);
  await expect(btn(page, 'Probá con Ana ↔ Beto')).toBeHidden();
  await shot(page, `${tag}-guia-5-reglas`);
  await btn(page, 'Siguiente').click();

  // Sortear con el botón de verdad
  await expect(card(page)).toContainText('Tocá Sortear');
  await shot(page, `${tag}-guia-6-sortear`);
  await page.locator('[data-act="draw"]').click();
  await expect(card(page)).toContainText('Mandar los links', { timeout: 15_000 });
  await shot(page, `${tag}-guia-7-links`);
  await btn(page, 'Siguiente').click();

  await expect(card(page)).toContainText('Lo que recibe cada uno');
  await btn(page, 'Abrir el regalo de Ana').click();

  // Página del regalo
  await expect(page).toHaveURL(/\/regalo\/#1\./);
  await expect(card(page)).toContainText('Primero confirma');
  await shot(page, `${tag}-guia-8-sos-vos`);
  await page.getByRole('button', { name: 'Sí, soy yo' }).click();

  await expect(card(page)).toContainText('Desatar el moño');
  await shot(page, `${tag}-guia-9-mono`);
  await btn(page, 'Desatalo por mí').click();

  await expect(card(page)).toContainText('Romper el papel');
  await btn(page, 'Rompelo por mí').click();

  await expect(card(page)).toContainText('A quién le regala', { timeout: 10_000 });
  await expect(page.locator('#inside .who')).not.toHaveText('Ana');
  await shot(page, `${tag}-guia-10-sorpresa`);
  await btn(page, 'Siguiente').click();

  await expect(card(page)).toContainText('Listo, eso es todo');
  await shot(page, `${tag}-guia-11-fin`);
  await btn(page, 'Borrar la prueba y terminar').click();

  // Vuelve al inicio, sin la prueba y sin guía
  await expect(page.locator('.hero-title')).toBeVisible();
  await expect(page.locator('#mine-section')).toBeHidden();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.hero-title')).toBeVisible();
  await page.waitForTimeout(500);
  await expect(card(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('la guía se puede pausar, cerrar y retomar', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('./');

  // "Ahora no" no la vuelve a ofrecer
  await btn(page, 'Ahora no').click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(500);
  await expect(card(page)).toHaveCount(0);

  // Se retoma desde el botón Guía
  await page.getByRole('button', { name: 'Guía' }).click();
  await btn(page, 'Armar el de prueba').click();
  await expect(card(page)).toContainText('Los datos del intercambio');

  // Si se va a otra pantalla, queda en pausa y ofrece volver
  await page.getByRole('button', { name: '← Mis sorteos' }).click();
  await expect(card(page)).toContainText('Guía en pausa');
  await expect(page.locator('#mine li')).toContainText('prueba');
  await btn(page, 'Seguir con la guía').click();
  await expect(card(page)).toContainText('Los datos del intercambio');

  // Se cierra con la ✕ en cualquier momento
  await card(page).getByRole('button', { name: 'Cerrar la guía' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('Guía');
  await page.reload();
  await page.waitForTimeout(500);
  await expect(card(page)).toHaveCount(0);

  // Y con Escape
  await page.getByRole('button', { name: 'Guía' }).click();
  await expect(card(page)).toContainText('Dos maneras');
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});
