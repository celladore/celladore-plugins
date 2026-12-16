import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { createHandler, configFromEnv } from '../src/server.mjs';
import { encryptToken, signProductRequest } from '../src/security.mjs';

const projectId = '22222222-2222-4222-8222-222222222222';
const taskId = '33333333-3333-4333-8333-333333333333';
const eventId = '11111111-1111-4111-8111-111111111111';

async function fixture(t, fetchImpl, db) {
  process.env.SLACK_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  const config = configFromEnv({ DATABASE_URL: 'postgres://unused', SLACK_PUBLIC_ORIGIN: 'https://slack.celladoresystems.com',
    SLACK_CLIENT_ID: 'client', SLACK_CLIENT_SECRET: 'client-secret', SLACK_SIGNING_SECRET: 'slack-secret',
    SLACK_TOKEN_ENCRYPTION_KEY: process.env.SLACK_TOKEN_ENCRYPTION_KEY, SLACK_OPERATOR_TOKEN: 'operator-secret',
    SLACK_BATON_SECRET: 'product-secret', SLACK_BATON_ADAPTER_URL: 'https://baton.example/internal/slack/commands',
    SLACK_BATON_BINDING_URL: 'https://baton.example/internal/slack/channel',
    BATON_APP_ORIGIN: 'https://app.baton.celladoresystems.com' });
  const server = createServer(createHandler({ pool: { query: async () => ({ rows: [{ '?column?': 1 }] }) }, config, db, fetchImpl }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.close(); delete process.env.SLACK_TOKEN_ENCRYPTION_KEY; });
  return `http://127.0.0.1:${server.address().port}`;
}

test('one signed command routes Baton through the private adapter', async (t) => {
  const calls = [];
  const db = { getCommandChannel: async () => ({ product: 'baton', project_id: projectId }) };
  const base = await fixture(t, async (url, options) => {
    calls.push({ url, options });
    return Response.json({ text: 'Task status: todo', response_type: 'in_channel' });
  }, db);
  const form = new URLSearchParams({ team_id: 'T12345678', user_id: 'U12345678', channel_id: 'C12345678',
    text: 'baton status 33333333', trigger_id: 'trigger-1' }).toString();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = `v0=${createHmac('sha256', 'slack-secret').update(`v0:${timestamp}:`).update(form).digest('hex')}`;
  const response = await fetch(`${base}/slack/commands`, { method: 'POST', body: form,
    headers: { 'x-slack-request-timestamp': timestamp, 'x-slack-signature': signature } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { response_type: 'ephemeral', text: 'Task status: todo' });
  assert.equal(calls.length, 1);
  assert.equal(JSON.parse(calls[0].options.body.toString()).text, 'status 33333333');
  const badSignature = `${signature.slice(0, -1)}${signature.endsWith('0') ? '1' : '0'}`;
  const rejected = await fetch(`${base}/slack/commands`, { method: 'POST', body: form,
    headers: { 'x-slack-request-timestamp': timestamp, 'x-slack-signature': badSignature } });
  assert.equal(rejected.status, 401);
});

test('operator installation uses one-time state and stores only encrypted bot token', async (t) => {
  let stateHash; let consumed = false; let saved;
  const db = {
    createState: async (_pool, hash) => { stateHash = hash; },
    consumeState: async (_pool, hash) => { if (hash !== stateHash || consumed) return false; consumed = true; return true; },
    saveInstall: async (_pool, teamId, encrypted) => { saved = { teamId, encrypted }; },
  };
  const base = await fixture(t, async (url) => {
    assert.equal(url, 'https://slack.com/api/oauth.v2.access');
    return Response.json({ ok: true, access_token: 'xoxb-secret', team: { id: 'T12345678' },
      scope: 'chat:write,commands,channels:read,groups:read,im:write' });
  }, db);
  assert.equal((await fetch(`${base}/admin/install`, { method: 'POST' })).status, 401);
  const start = await fetch(`${base}/admin/install`, { method: 'POST', headers: { authorization: 'Bearer operator-secret' } });
  assert.equal(start.status, 200);
  const installUrl = new URL((await start.json()).installUrl);
  const state = installUrl.searchParams.get('state');
  const callback = `${base}/slack/oauth/callback?state=${state}&code=temporary`;
  assert.equal((await fetch(callback)).status, 200);
  assert.equal(saved.teamId, 'T12345678');
  assert.equal(saved.encrypted.includes('xoxb-secret'), false);
  assert.equal((await fetch(callback)).status, 403);
});

test('operator channel configuration signs a Baton mirror update', async (t) => {
  let saved = 0;
  const db = { getInstall: async () => ({ bot_token_ciphertext: encryptToken('xoxb-private') }),
    saveChannel: async () => { saved++; return true; } };
  let mirrored = 0;
  const base = await fixture(t, async (url, options) => {
    if (url === 'https://slack.com/api/conversations.info') return Response.json({ ok: true, channel: { id: 'C12345678', is_member: true } });
    assert.equal(url, 'https://baton.example/internal/slack/channel');
    assert.ok(options.headers['x-celladore-signature']);
    mirrored++;
    return Response.json({ ok: true });
  }, db);
  const body = Buffer.from(JSON.stringify({ product: 'baton', projectId, teamId: 'T12345678', channelId: 'C12345678', enabled: true }));
  assert.equal((await fetch(`${base}/admin/channels`, { method: 'POST', body })).status, 401);
  const reply = await fetch(`${base}/admin/channels`, { method: 'POST', body, headers: { authorization: 'Bearer operator-secret' } });
  assert.equal(reply.status, 200);
  assert.equal(saved, 1);
  assert.equal(mirrored, 1);
});

test('notification receipt deduplicates provider posting', async (t) => {
  let posts = 0; let state = 'pending';
  const db = {
    getEventDelivery: async () => state === 'pending' ? null : { state, payload_hash: payloadHash, destination_key: 'channel:C12345678', provider_channel: 'C12345678', provider_ts: '123.456' },
    getInstall: async () => ({ bot_token_ciphertext: encryptToken('xoxb-private') }),
    getProjectChannel: async () => ({ channel_id: 'C12345678', enabled: true }),
    beginDelivery: async () => state === 'pending' ? { state: 'claimed' } : { state, provider_channel: 'C12345678', provider_ts: '123.456' },
    finishDelivery: async (_pool, _product, _eventId, _dest, next) => { state = next; },
  };
  const base = await fixture(t, async (url) => {
    assert.equal(url, 'https://slack.com/api/chat.postMessage');
    posts += 1; return Response.json({ ok: true, channel: 'C12345678', ts: '123.456' });
  }, db);
  const payload = Buffer.from(JSON.stringify({ product: 'baton', eventId, projectId, taskId,
    teamId: 'T12345678', eventType: 'task.created', destination: 'channel',
    taskUrl: `https://app.baton.celladoresystems.com/tasks/${taskId}` }));
  const payloadHash = createHash('sha256').update(payload).digest('hex');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const headers = { 'x-celladore-timestamp': timestamp,
    'x-celladore-signature': signProductRequest(payload, timestamp, 'product-secret') };
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(`${base}/internal/notifications`, { method: 'POST', body: payload, headers });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).accepted, true);
  }
  assert.equal(posts, 1);
});

test('accepted receipt survives a disabled channel without another post', async (t) => {
  let calls = 0;
  const payload = Buffer.from(JSON.stringify({ product: 'baton', eventId, projectId, taskId,
    teamId: 'T12345678', eventType: 'task.created', destination: 'channel',
    taskUrl: `https://app.baton.celladoresystems.com/tasks/${taskId}` }));
  const db = { getEventDelivery: async () => ({ state: 'accepted', payload_hash: createHash('sha256').update(payload).digest('hex'),
    destination_key: 'channel:C12345678', provider_channel: 'C12345678', provider_ts: '123.456' }),
  getInstall: async () => { calls++; return null; } };
  const base = await fixture(t, async () => { calls++; throw new Error('should not send'); }, db);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const response = await fetch(`${base}/internal/notifications`, { method: 'POST', body: payload,
    headers: { 'x-celladore-timestamp': timestamp, 'x-celladore-signature': signProductRequest(payload, timestamp, 'product-secret') } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).replayed, true);
  assert.equal(calls, 0);
});

test('DM opens a conversation and uncertain Slack response is not retryable', async (t) => {
  let calls = 0; let finalState;
  const db = { getEventDelivery: async () => null,
    getInstall: async () => ({ bot_token_ciphertext: encryptToken('xoxb-private') }),
    getProjectChannel: async () => ({ channel_id: 'C12345678', enabled: true }),
    beginDelivery: async (_pool, _product, _event, key) => { assert.equal(key, 'dm:U12345678'); return { state: 'claimed' }; },
    finishDelivery: async (_pool, _product, _event, _key, state) => { finalState = state; } };
  const base = await fixture(t, async (url, options) => {
    calls++;
    if (url.endsWith('conversations.open')) return Response.json({ ok: true, channel: { id: 'D12345678' } });
    assert.equal(JSON.parse(options.body).channel, 'D12345678');
    return new Response('', { status: 500 });
  }, db);
  const payload = Buffer.from(JSON.stringify({ product: 'baton', eventId, projectId, taskId,
    teamId: 'T12345678', eventType: 'task.created', destination: 'dm', slackUserId: 'U12345678',
    taskUrl: `https://app.baton.celladoresystems.com/tasks/${taskId}` }));
  const timestamp = String(Math.floor(Date.now() / 1000));
  const response = await fetch(`${base}/internal/notifications`, { method: 'POST', body: payload,
    headers: { 'x-celladore-timestamp': timestamp, 'x-celladore-signature': signProductRequest(payload, timestamp, 'product-secret') } });
  assert.equal(response.status, 409);
  assert.equal(finalState, 'ambiguous');
  assert.equal(calls, 2);
});
