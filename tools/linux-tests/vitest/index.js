// Minimaler Ersatz für vitest: describe/it/expect, führt Tests nacheinander aus
const tests = [];
let prefix = [];
function describe(name, fn) { prefix.push(name); fn(); prefix.pop(); }
function it(name, fn, timeout) { tests.push({ name: [...prefix, name].join(" › "), fn }); }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function expect(v) {
  const m = (neg) => {
    const ok = (c, msg) => { if (neg ? c : !c) throw new Error((neg ? "NICHT: " : "") + msg); };
    return {
      toBe: (e) => ok(Object.is(v, e), `${String(v)} soll ${String(e)} sein`),
      toEqual: (e) => ok(eq(v, e), `${JSON.stringify(v)} soll ${JSON.stringify(e)} gleichen`),
      toBeNull: () => ok(v === null, `${String(v)} soll null sein`),
      toBeGreaterThan: (e) => ok(v > e, `${v} soll > ${e} sein`),
      toBeGreaterThanOrEqual: (e) => ok(v >= e, `${v} soll >= ${e} sein`),
      toBeLessThan: (e) => ok(v < e, `${v} soll < ${e} sein`),
      toBeCloseTo: (e, d = 2) => ok(Math.abs(v - e) < Math.pow(10, -d) / 2, `${v} soll ≈ ${e} sein`),
      toContain: (e) => ok(v.includes(e), `${JSON.stringify(v)} soll ${String(e)} enthalten`),
      toThrow: () => { let t = false; try { v(); } catch { t = true; } ok(t, "soll werfen"); },
    };
  };
  const o = m(false); o.not = m(true); return o;
}
async function run() {
  let pass = 0, fail = 0;
  for (const t of tests) {
    const t0 = Date.now();
    try { await t.fn(); pass++; console.log(`  ✓ ${t.name} (${Date.now() - t0} ms)`); }
    catch (e) { fail++; console.log(`  ✗ ${t.name}\n      ${e.message}`); }
  }
  console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen`);
  process.exitCode = fail ? 1 : 0;
}
module.exports = { describe, it, test: it, expect, run };
