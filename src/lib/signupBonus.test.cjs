const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(readFileSync(`${__dirname}/signupBonus.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(compiled, { exports: mod.exports, module: mod, Number });
const { claimsGrantedNow } = mod.exports;

test('bonus granted now: the server number is shown', () =>
  assert.equal(claimsGrantedNow({ success: true, awarded: true, nctr: 25, claims: 5 }), 5));
test('bonus already given: nothing is shown', () =>
  assert.equal(claimsGrantedNow({ success: true, awarded: false, reason: 'already_awarded' }), null));
test('failed or missing answer: nothing is shown', () => {
  assert.equal(claimsGrantedNow({ success: false, error: 'not_authenticated' }), null);
  assert.equal(claimsGrantedNow(null), null);
  assert.equal(claimsGrantedNow({ success: true, awarded: true, claims: 0 }), null);
});
