const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function mode({ isAdmin = false, sponsor = null, live = false }) {
  const source = readFileSync(`${__dirname}/ContributeEntry.tsx`, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  const wizard = function Wizard() {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
      if (name.includes('react-router-dom')) {
        const params = new URLSearchParams();
        return { Link: (props) => ({ type: 'a', props }), useSearchParams: () => [params, () => {}] };
      }
      if (name.includes('useAdminRole')) return { useAdminRole: () => ({ isAdmin, isLoading: false }) };
      if (name.includes('useSponsor')) return { useSponsor: () => ({ sponsor, loading: false }) };
      if (name.includes('useMemberContributeLive')) return { useMemberContributeLive: () => ({ live, loading: false }) };
      if (name.includes('ContributeWizard')) return { ContributeWizard: wizard };
      return {};
    },
  });
  const result = exports.ContributeEntry();
  return { rendersWizard: result.type === wizard, brandMode: result.props.brandMode === true };
}

test('a member cannot enter the wizard while member contributions are paused', () => {
  assert.equal(mode({ live: false }).rendersWizard, false);
});
test('an active linked sponsor enters brand mode while member contributions are paused', () => {
  assert.deepEqual(mode({ sponsor: { is_active: true }, live: false }), { rendersWizard: true, brandMode: true });
});
test('an inactive linked sponsor cannot enter the wizard', () => {
  assert.equal(mode({ sponsor: { is_active: false }, live: false }).rendersWizard, false);
});
test('an admin retains wizard access while member contributions are paused', () => {
  assert.equal(mode({ isAdmin: true, live: false }).rendersWizard, true);
});
test('a member can enter the wizard when member contributions are live', () => {
  assert.equal(mode({ live: true }).rendersWizard, true);
});