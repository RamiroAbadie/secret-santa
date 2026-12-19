import { test } from 'node:test';
import assert from 'node:assert/strict';
import { draw, isValid, DrawError } from '../../site/js/lib/draw.js';

const names = (n) => Array.from({ length: n }, (_, i) => 'p' + i);

test('nadie se regala a sí mismo y todos reciben uno', () => {
  for (let n = 3; n <= 40; n++) {
    const ids = names(n);
    const a = draw(ids);
    assert.ok(isValid(a, ids), `n=${n}`);
  }
});

test('respeta exclusiones de pareja (en los dos sentidos)', () => {
  const ids = ['ana', 'tomi', 'juli', 'fede', 'caro', 'nico'];
  const ex = [
    { from: 'ana', to: 'tomi' }, { from: 'tomi', to: 'ana' },
    { from: 'juli', to: 'fede' }, { from: 'fede', to: 'juli' },
  ];
  for (let i = 0; i < 300; i++) {
    const a = draw(ids, ex);
    assert.ok(isValid(a, ids, ex));
    assert.notEqual(a.get('ana'), 'tomi');
    assert.notEqual(a.get('fede'), 'juli');
  }
});

test('noMutual evita cruces A→B y B→A', () => {
  const ids = names(6);
  for (let i = 0; i < 300; i++) {
    const a = draw(ids, [], { noMutual: true });
    assert.ok(isValid(a, ids, [], { noMutual: true }));
  }
});

test('singleLoop arma una sola ronda', () => {
  const ids = names(9);
  for (let i = 0; i < 200; i++) {
    const a = draw(ids, [], { singleLoop: true });
    assert.ok(isValid(a, ids, [], { singleLoop: true }));
  }
});

test('singleLoop con exclusiones', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const ex = [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }, { from: 'c', to: 'd' }];
  for (let i = 0; i < 200; i++) {
    const a = draw(ids, ex, { singleLoop: true });
    assert.ok(isValid(a, ids, ex, { singleLoop: true }));
  }
});

test('es aleatorio (aparecen distintas combinaciones)', () => {
  const ids = names(5);
  const seen = new Set();
  for (let i = 0; i < 300; i++) seen.add(JSON.stringify([...draw(ids)].sort()));
  assert.ok(seen.size > 20, `sólo ${seen.size} combinaciones`);
});

test('menos de 3 personas es error', () => {
  assert.throws(() => draw(['a', 'b']), (e) => e instanceof DrawError && e.code === 'too-few');
});

test('alguien sin a quién regalarle da un error con nombre', () => {
  const ids = ['a', 'b', 'c'];
  const ex = [{ from: 'a', to: 'b' }, { from: 'a', to: 'c' }];
  assert.throws(() => draw(ids, ex), (e) => e.code === 'no-receiver' && e.who === 'a');
});

test('combinación imposible se detecta', () => {
  // 3 personas, a no puede a b, b no puede a c → a→c, b→a, c→b obligado; pero c no puede a b
  const ids = ['a', 'b', 'c'];
  const ex = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'b' }];
  assert.throws(() => draw(ids, ex), (e) => e instanceof DrawError);
});

test('grupo grande con muchas exclusiones no se cuelga', () => {
  const ids = names(80);
  const ex = [];
  for (let i = 0; i < 80; i += 2) ex.push({ from: ids[i], to: ids[i + 1] }, { from: ids[i + 1], to: ids[i] });
  const a = draw(ids, ex, { noMutual: true });
  assert.ok(isValid(a, ids, ex, { noMutual: true }));
  const b = draw(ids, ex, { singleLoop: true });
  assert.ok(isValid(b, ids, ex, { singleLoop: true }));
});
