// Sorteo: asigna a cada persona alguien a quien regalarle.
//
// Reglas:
//  - nadie se regala a sí mismo
//  - se respetan las exclusiones (from no le puede regalar a to)
//  - opcional `noMutual`: evita que A→B y B→A al mismo tiempo
//  - opcional `singleLoop`: arma una única ronda A→B→C→…→A
//
// Es una búsqueda con backtracking sobre un orden aleatorio, usando
// crypto.getRandomValues para el azar. Para grupos de amigos/familia/laburo
// (hasta ~100 personas) es instantáneo. Si no encuentra combinación
// devuelve un error explicando por qué, cuando se puede saber.

export class DrawError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.code = code;
    Object.assign(this, extra);
  }
}

export function randomInt(max) {
  // entero uniforme en [0, max)
  if (max <= 0) throw new RangeError('max must be > 0');
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let x;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % max;
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * @param {string[]} ids  identificadores de participantes
 * @param {{from:string,to:string}[]} exclusions
 * @param {{noMutual?:boolean, singleLoop?:boolean, maxSteps?:number}} options
 * @returns {Map<string,string>} giver -> receiver
 */
export function draw(ids, exclusions = [], options = {}) {
  const { noMutual = false, singleLoop = false, maxSteps = 200000 } = options;
  const n = ids.length;
  if (new Set(ids).size !== n) throw new DrawError('duplicates', 'Hay participantes repetidos.');
  if (n < 3) throw new DrawError('too-few', 'Hacen falta al menos 3 personas para que tenga gracia.');

  const forbidden = new Set(exclusions.map((e) => e.from + '\u0000' + e.to));
  const allowed = (a, b) => a !== b && !forbidden.has(a + '\u0000' + b);

  // Chequeos rápidos para dar un mensaje claro
  for (const a of ids) {
    if (!ids.some((b) => allowed(a, b))) {
      throw new DrawError('no-receiver', 'no tiene a quién regalarle con estas exclusiones.', { who: a });
    }
    if (!ids.some((b) => allowed(b, a))) {
      throw new DrawError('no-giver', 'no tiene quién le regale con estas exclusiones.', { who: a });
    }
  }

  let steps = 0;
  const budget = () => {
    if (++steps > maxSteps) throw new DrawError('impossible', 'No encontré ninguna combinación posible. Probá sacando alguna exclusión.');
  };

  const result = singleLoop ? drawLoop(ids, allowed, budget) : drawFree(ids, allowed, noMutual && n > 2, budget);
  if (!result) {
    throw new DrawError('impossible', 'No hay ninguna combinación posible con estas reglas. Probá sacando alguna exclusión.');
  }
  return result;
}

function drawFree(ids, allowed, noMutual, budget) {
  // Ordenamos los que dan por "más restringido primero" (con desempate aleatorio)
  // para podar rápido, y probamos receptores en orden aleatorio.
  const options = new Map(ids.map((a) => [a, ids.filter((b) => allowed(a, b))]));
  const givers = shuffle(ids).sort((a, b) => options.get(a).length - options.get(b).length);
  const taken = new Set();
  const assign = new Map();

  const go = (i) => {
    budget();
    if (i === givers.length) return true;
    const g = givers[i];
    for (const r of shuffle(options.get(g))) {
      if (taken.has(r)) continue;
      if (noMutual && assign.get(r) === g) continue;
      taken.add(r);
      assign.set(g, r);
      if (go(i + 1)) return true;
      taken.delete(r);
      assign.delete(g);
    }
    return false;
  };
  return go(0) ? assign : null;
}

function drawLoop(ids, allowed, budget) {
  const order = shuffle(ids);
  const start = order[0];
  const path = [start];
  const used = new Set([start]);

  const go = () => {
    budget();
    const last = path[path.length - 1];
    if (path.length === ids.length) return allowed(last, start);
    for (const next of shuffle(ids)) {
      if (used.has(next) || !allowed(last, next)) continue;
      used.add(next);
      path.push(next);
      if (go()) return true;
      path.pop();
      used.delete(next);
    }
    return false;
  };
  if (!go()) return null;
  const assign = new Map();
  path.forEach((g, i) => assign.set(g, path[(i + 1) % path.length]));
  return assign;
}

/** Valida una asignación (útil para tests y como red de seguridad antes de generar links). */
export function isValid(assign, ids, exclusions = [], { noMutual = false, singleLoop = false } = {}) {
  if (assign.size !== ids.length) return false;
  const receivers = new Set(assign.values());
  if (receivers.size !== ids.length) return false;
  const forbidden = new Set(exclusions.map((e) => e.from + '\u0000' + e.to));
  for (const [g, r] of assign) {
    if (g === r || !ids.includes(r) || forbidden.has(g + '\u0000' + r)) return false;
    if (noMutual && ids.length > 2 && assign.get(r) === g) return false;
  }
  if (singleLoop) {
    const seen = new Set();
    let cur = ids[0];
    do { seen.add(cur); cur = assign.get(cur); } while (cur !== ids[0] && seen.size <= ids.length);
    if (seen.size !== ids.length) return false;
  }
  return true;
}
