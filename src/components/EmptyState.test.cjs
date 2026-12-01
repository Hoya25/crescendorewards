const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function submissionAction(canList) {
  const source = readFileSync(`${__dirname}/EmptyState.tsx`, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    require(name) {
      if (name === 'react/jsx-runtime') return { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
      if (name.includes('useContributeAccess')) return { useContributeAccess: () => ({ canList }) };
      return {};
    },
  });
  return exports.NoSubmissionsEmpty().props;
}

test('paused members receive no submission action', () => {
  const result = submissionAction(false);
  assert.equal(result.actionHref, undefined);
  assert.equal(result.actionLabel, undefined);
});
test('authorized contributors retain the existing submission destination', () => {
  assert.equal(submissionAction(true).actionHref, '/submit-reward');
});