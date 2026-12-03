const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const compiled = ts.transpileModule(readFileSync(`${__dirname}/joinLink.ts`, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const mod = { exports: {} };
vm.runInNewContext(compiled, { exports: mod.exports, module: mod, URL, URLSearchParams });
const { buildJoinHref } = mod.exports;
const BASE = 'https://bountyhunter.nctr.live/auth?mode=signup';
const href = (path, params = {}) => {
  const [pathname, q = ''] = path.split('?');
  return buildJoinHref(BASE, { pathname, search: q ? `?${q}` : '', ...params });
};

test('no code goes to plain sign-up', () => assert.equal(href('/join'), BASE));
test('ref query is a referral code', () => assert.equal(href('/join?ref=TESTCODE'), `${BASE}&ref=TESTCODE`));
test('invite query is a referral code', () => assert.equal(href('/join?invite=TESTCODE'), `${BASE}&ref=TESTCODE`));
test('/ref/:code is a referral code', () => assert.equal(href('/ref/TESTCODE', { code: 'TESTCODE' }), `${BASE}&ref=TESTCODE`));
test('/invite/:code is a referral code', () => assert.equal(href('/invite/TESTCODE', { code: 'TESTCODE' }), `${BASE}&ref=TESTCODE`));
test('code query is an invite code', () => assert.equal(href('/join?code=TESTCODE'), `${BASE}&code=TESTCODE`));
test('slug goes to BH join entry', () => assert.equal(href('/join/testhandle', { slug: 'testhandle' }), 'https://bountyhunter.nctr.live/join/testhandle'));
test('Mall post-login return_to is kept', () =>
  assert.equal(href('/join?return_to=https%3A%2F%2Fthemall.nctr.live%2Fpost-login%3Fnext%3D%252Fstatus'),
    `${BASE}&return_to=https%3A%2F%2Fthemall.nctr.live%2Fpost-login%3Fnext%3D%252Fstatus`));
test('other return_to is dropped', () => assert.equal(href('/join?return_to=https%3A%2F%2Fexample.com'), BASE));
test('codes are sanitised', () => assert.equal(href('/join?ref=bad%20code%3Cx%3E'), `${BASE}&ref=badcodex`));
test('code longer than 40 is cut', () => assert.equal(href(`/join?ref=${'a'.repeat(50)}`), `${BASE}&ref=${'a'.repeat(40)}`));
test('code empty after cleaning is dropped', () => assert.equal(href('/join?ref=%3C%3E'), BASE));
