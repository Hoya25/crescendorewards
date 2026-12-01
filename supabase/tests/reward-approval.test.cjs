const { test } = require('node:test');
const assert = require('node:assert/strict');

async function rows(table, filter) {
  const { PIPELINE_TEST_URL: url, PIPELINE_TEST_KEY: key, PIPELINE_TEST_TOKEN: token } = process.env;
  assert.ok(url && key && token, 'Authenticated test configuration is required');
  const response = await fetch(`${url}/rest/v1/${table}?${filter}`, {
    headers: { apikey: key, Authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200);
  return response.json();
}

test('a sponsor-linked submission without written approval remains pending and has no reward', async () => {
  const id = process.env.PIPELINE_TEST_BRAND;
  assert.ok(id);
  const submissions = await rows('reward_submissions', `id=eq.${id}`);
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].status, 'pending');
  assert.equal((await rows('rewards', `submission_id=eq.${id}`)).length, 0);
});

test('reapproval and a child version retain one reward with the original identity', async () => {
  const id = process.env.PIPELINE_TEST_SUBMISSION;
  const parent = process.env.PIPELINE_TEST_PARENT;
  const reward = process.env.PIPELINE_TEST_REWARD;
  assert.ok(id && parent && reward);
  const result = await rows('rewards', `submission_id=in.(${id},${parent})`);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, reward);
  assert.equal(result[0].submission_id, id);
});

test('approval preserves shipping fulfillment and the submitted delivery instructions', async () => {
  const [reward] = await rows('rewards', `id=eq.${process.env.PIPELINE_TEST_REWARD}`);
  assert.equal(reward.delivery_method, 'shipping');
  assert.equal(reward.delivery_instructions, 'PIPELINE_VERIFY_SHIPPING_NOTES');
});

test('approval derives three units from fixed inventory', async () => {
  const [reward] = await rows('rewards', `id=eq.${process.env.PIPELINE_TEST_REWARD}`);
  assert.equal(reward.stock_quantity, 3);
});

test('approval carries the Gold requirement to every tier gate', async () => {
  const [reward] = await rows('rewards', `id=eq.${process.env.PIPELINE_TEST_REWARD}`);
  assert.equal(reward.min_tier_required, 'gold');
  assert.equal(reward.required_status_tier, 'gold');
  assert.equal(reward.min_status_tier, 'gold');
});

test('approval preserves submitted claim cost and tier pricing', async () => {
  const [reward] = await rows('rewards', `id=eq.${process.env.PIPELINE_TEST_REWARD}`);
  assert.equal(reward.claims_required, 2);
  assert.equal(reward.cost, 2);
  assert.deepEqual(reward.status_tier_claims_cost, { gold: 2 });
});

test('reapproval preserves presentation settings and the existing claim counter', async () => {
  const [reward] = await rows('rewards', `id=eq.${process.env.PIPELINE_TEST_REWARD}`);
  assert.equal(reward.is_featured, true);
  assert.equal(reward.display_order, 7);
  assert.equal(reward.total_claims, 4);
});