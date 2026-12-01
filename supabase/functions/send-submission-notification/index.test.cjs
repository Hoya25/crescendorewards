const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

async function invoke(status, admin = true) {
  const source = readFileSync(`${__dirname}/index.ts`, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const notifications = [];
  const sends = [];
  let handler;
  const client = {
    from(table) {
      const query = {
        select() { return query; }, eq() { return query; },
        async maybeSingle() { return { data: { id: 'submission', user_id: 'owner', title: 'Reward', category: 'experiences', change_request_reason: 'RECORDED_CHANGE_REASON', rejection_reason: 'RECORDED_REJECTION_REASON' } }; },
        async single() { return { data: { email: 'owner@example.invalid', full_name: 'Owner' } }; },
        async insert(row) { assert.equal(table, 'notifications'); notifications.push(row); return {}; },
      };
      return query;
    },
  };
  vm.runInNewContext(compiled, {
    exports: {}, Request, Response, console: { log() {}, error() {} },
    Deno: { env: { get: (name) => name === 'ADMIN_EMAIL' ? 'admin@example.invalid' : 'test-only' } },
    require(name) {
      if (name.includes('/http/server')) return { serve: (callback) => { handler = callback; } };
      if (name.includes('resend@')) return { Resend: class { emails = { send: async (row) => { sends.push(row); return { data: { id: 'accepted' } }; } }; } };
      if (name.includes('supabase-js')) return { createClient: () => client };
      if (name.includes('/cors')) return { getCorsHeaders: () => ({}), handleCorsPreflightRequest: () => null };
      if (name.includes('push-to-godview')) return { pushToGodview: () => {} };
      if (name.includes('/auth')) return { isInternalCaller: () => false, getAuthUserId: async () => 'owner', isAdminUser: async () => admin, safeText: (s) => s, unauthorized: () => new Response('{}', { status: 401 }) };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  const response = await handler(new Request('https://example.invalid/notification', {
    method: 'POST', body: JSON.stringify({ submissionId: 'submission', status, userId: 'forged-owner', rejectionReason: 'FORGED_REASON' }),
  }));
  return { response, notifications, sends };
}

test('change-request notifications use the stored owner and reason rather than request fields', async () => {
  const result = await invoke('needs_changes');
  assert.equal(result.response.status, 200);
  assert.equal(result.notifications.length, 1);
  assert.equal(result.notifications[0].user_id, 'owner');
  assert.ok(result.notifications[0].message.includes('RECORDED_CHANGE_REASON'));
  assert.equal(result.sends.length, 0);
});
test('rejection notifications use the recorded reason rather than the client reason', async () => {
  const result = await invoke('rejected');
  assert.equal(result.notifications.length, 1);
  assert.ok(result.notifications[0].message.includes('RECORDED_REJECTION_REASON'));
  assert.ok(!result.notifications[0].message.includes('FORGED_REASON'));
  assert.equal(result.sends.length, 0);
});
test('the pending alert sends only to the configured admin, not the submitter', async () => {
  const result = await invoke('pending', false);
  assert.equal(result.response.status, 200);
  assert.equal(result.sends.length, 1);
  assert.deepEqual(Array.from(result.sends[0].to), ['admin@example.invalid']);
  assert.equal((await result.response.json()).admin.id, 'accepted');
});
test('a non-admin cannot trigger a decision notification', async () => {
  const result = await invoke('needs_changes', false);
  assert.equal(result.response.status, 401);
  assert.equal(result.notifications.length, 0);
  assert.equal(result.sends.length, 0);
});