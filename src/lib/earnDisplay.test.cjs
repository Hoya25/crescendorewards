const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(readFileSync(`${__dirname}/earnDisplay.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(compiled, { exports: mod.exports, module: mod, Math });
const { earningNote, countUpValue } = mod.exports;

test('earnings note is cut at " · BH bounty"', () =>
  assert.equal(
    earningNote("Shopify order #1030 — NCTR Gift Card |Shop when you're ready. Earn now. · BH bounty 1f3dbc27-c4d2-4420-8596-a5646ca81080"),
    "Shopify order #1030 — NCTR Gift Card |Shop when you're ready. Earn now."));
test('a note without that text is shown whole; an empty note shows nothing', () => {
  assert.equal(earningNote('Shopify order #1019 — Bubble-free stickers'), 'Shopify order #1019 — Bubble-free stickers');
  assert.equal(earningNote(null), '');
});
test('count-up never shows a negative number, even when the first frame is early', () => {
  assert.equal(countUpValue(0, 19357, -0.3, 800), 0);
  for (let t = -5; t <= 900; t += 7) {
    const v = countUpValue(0, 19357, t, 800);
    assert.ok(v >= 0 && v <= 19357, `${t} -> ${v}`);
  }
});
test('count-up ends on the stored value', () => {
  assert.equal(countUpValue(0, 19357, 800, 800), 19357);
  assert.equal(countUpValue(0, 19357, 5000, 800), 19357);
  assert.equal(countUpValue(120, 19357, 1, 0), 19357);
});
