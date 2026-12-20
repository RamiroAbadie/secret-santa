import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitNames, nameKey, countdown, formatBudget } from '../../site/js/lib/format.js';

test('splitNames entiende listas pegadas de un chat', () => {
  assert.deepEqual(splitNames('Ana, Tomi y Juli'), ['Ana', 'Tomi', 'Juli']);
  assert.deepEqual(splitNames('1. Ana\n2) Tomi\n- Juli\n• Fede\n\n'), ['Ana', 'Tomi', 'Juli', 'Fede']);
  assert.deepEqual(splitNames('  María   José ; Pato'), ['María José', 'Pato']);
});

test('nameKey ignora tildes y mayúsculas', () => {
  assert.equal(nameKey(' Martín  Pérez '), nameKey('martin perez'));
});

test('countdown', () => {
  const now = new Date(2026, 11, 19, 15, 0);
  assert.equal(countdown('2026-12-19', now), '¡es hoy!');
  assert.equal(countdown('2026-12-20', now), 'es mañana');
  assert.equal(countdown('2026-12-24', now), 'faltan 5 días');
  assert.equal(countdown('2026-12-01', now), '');
});

test('formatBudget', () => {
  assert.match(formatBudget(20000), /20\.000/);
  assert.equal(formatBudget(0), '');
  assert.equal(formatBudget('nada'), '');
});
