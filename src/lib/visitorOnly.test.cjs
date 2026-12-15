const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file) {
  const compiled = ts.transpileModule(readFileSync(`${__dirname}/${file}`, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: () => ({}) });
  return exports;
}

test('the launch button shows to signed-out visitors only', () => {
  const { launchButtonVisible } = load('visitorOnly.ts');
  assert.equal(launchButtonVisible({ signedIn: false, loading: false }), true);
  assert.equal(launchButtonVisible({ signedIn: true, loading: false }), false);
  assert.equal(launchButtonVisible({ signedIn: false, loading: true }), false);
  assert.equal(launchButtonVisible({ signedIn: true, loading: true }), false);
});

test('the assistant switch is off and the app frame renders the button only through it', () => {
  const flags = readFileSync(`${__dirname}/featureFlags.ts`, 'utf8');
  assert.match(flags, /export const ASSISTANT_ENABLED = false;/);
  const frame = readFileSync(`${__dirname}/../components/layout/AppLayout.tsx`, 'utf8');
  const uses = frame.match(/<WingmanFAB\b/g) || [];
  assert.equal(uses.length, 1);
  assert.match(frame, /\{ASSISTANT_ENABLED && <WingmanFAB \/>\}/);
});
