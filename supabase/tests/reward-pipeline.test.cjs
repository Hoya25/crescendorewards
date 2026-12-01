const { test } = require('node:test');
const assert = require('node:assert/strict');

// Run against a non-admin account without a sponsor. Credentials are supplied by the verification runner.
const url = process.env.PIPELINE_TEST_URL;
const key = process.env.PIPELINE_TEST_KEY;
const token = process.env.PIPELINE_TEST_TOKEN;
const userId = process.env.PIPELINE_TEST_USER;

async function insert(extra) {
  assert.ok(url && key && token && userId, 'Authenticated test configuration is required');
  const response = await fetch(`${url}/rest/v1/reward_submissions`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      user_id: userId, title: 'PIPELINE_VERIFY_REFUSED', description: 'Verification only',
      category: 'experiences', reward_type: 'other', lock_rate: '360', nctr_value: 0,
      ...extra,
    }),
  });
  return { status: response.status, body: await response.json() };
}

test('a non-admin without an active sponsor cannot insert a brand submission', async () => {
  const result = await insert({ is_brand_submission: true });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, 'sponsor_link_required');
});
test('a non-admin cannot insert a contributor submission while paused', async () => {
  const result = await insert({ reward_origin: 'contributor' });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, 'member_contributions_paused');
});
test('a non-admin cannot use admin_manual to bypass the contributor pause', async () => {
  const result = await insert({ reward_origin: 'admin_manual', is_brand_submission: false });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, 'member_contributions_paused');
});