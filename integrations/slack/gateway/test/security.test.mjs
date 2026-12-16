import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { decryptToken, encryptToken, signProductRequest, taskMessage, validateNotification,
  verifyProductRequest, verifySlackRequest } from '../src/security.mjs';

test('Slack request verification uses exact body and rejects replay', () => {
  const body = Buffer.from('team_id=T12345678&text=baton+status');
  const timestamp = '1700000000';
  const signature = `v0=${createHmac('sha256', 'slack-secret').update(`v0:${timestamp}:`).update(body).digest('hex')}`;
  assert.equal(verifySlackRequest(body, timestamp, signature, 'slack-secret', 1700000000), true);
  assert.equal(verifySlackRequest(Buffer.from('team_id=T12345678&text=baton%20status'), timestamp, signature, 'slack-secret', 1700000000), false);
  assert.equal(verifySlackRequest(body, timestamp, signature, 'slack-secret', 1700000301), false);
});

test('product signature binds exact body and timestamp', () => {
  const body = Buffer.from('{"product":"baton"}');
  const signature = signProductRequest(body, '1700000000', 'product-secret');
  assert.equal(verifyProductRequest(body, '1700000000', signature, 'product-secret', 1700000000), true);
  assert.equal(verifyProductRequest(Buffer.from('{"product":"docket"}'), '1700000000', signature, 'product-secret', 1700000000), false);
  assert.equal(verifyProductRequest(body, '1700000000', signature, 'product-secret', 1700000301), false);
});

test('bot token is encrypted and tamper-evident', () => {
  process.env.SLACK_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  const envelope = encryptToken('xoxb-secret');
  assert.equal(envelope.includes('xoxb-secret'), false);
  assert.equal(decryptToken(envelope), 'xoxb-secret');
  const parts = envelope.split(':');
  parts[2] = `${parts[2].startsWith('A') ? 'B' : 'A'}${parts[2].slice(1)}`;
  assert.throws(() => decryptToken(parts.join(':')));
  delete process.env.SLACK_TOKEN_ENCRYPTION_KEY;
});

test('channel message is redacted and DM title is escaped', () => {
  const base = { product: 'baton', eventId: '11111111-1111-4111-8111-111111111111',
    projectId: '22222222-2222-4222-8222-222222222222', taskId: '33333333-3333-4333-8333-333333333333',
    teamId: 'T12345678', eventType: 'task.created', taskUrl: 'https://app.baton.celladoresystems.com/tasks/33333333-3333-4333-8333-333333333333' };
  assert.equal(validateNotification({ ...base, destination: 'channel' }, 'https://app.baton.celladoresystems.com')?.product, 'baton');
  assert.equal(validateNotification({ ...base, destination: 'channel', title: 'secret' }, 'https://app.baton.celladoresystems.com'), null);
  assert.equal(taskMessage({ ...base, destination: 'channel' }).includes('secret'), false);
  assert.match(taskMessage({ ...base, destination: 'dm', slackUserId: 'U12345678', title: 'Review <budget> & plan' }), /&lt;budget&gt; &amp; plan/);
  assert.equal(validateNotification({ ...base, destination: 'dm', slackUserId: 'U12345678', taskUrl: 'https://evil.example/tasks/33333333-3333-4333-8333-333333333333' }, 'https://app.baton.celladoresystems.com'), null);
});
