const ok = (v, m) => { if (!v) throw new Error(m || 'esperava verdadeiro'); };
const equal = (a, b, m) => ok(Object.is(a, b), m || `${a} em vez de ${b}`);
const deepEqual = (a, b) => equal(JSON.stringify(a), JSON.stringify(b));
export default { ok, equal, deepEqual };
