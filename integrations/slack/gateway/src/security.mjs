import { createCipheriv, createDecipheriv, createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const hex = (value) => /^[0-9a-f]{64}$/.test(value);
const safeEquals = (a, b) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

export function verifySlackRequest(body, timestamp, signature, secret, now = Math.floor(Date.now() / 1000)) {
  if (!secret || !/^\d{10}$/.test(timestamp ?? '') || !/^v0=[0-9a-f]{64}$/.test(signature ?? '')) return false;
  if (Math.abs(now - Number(timestamp)) > 300) return false;
  const expected = `v0=${createHmac('sha256', secret).update(`v0:${timestamp}:`).update(body).digest('hex')}`;
  return safeEquals(expected, signature);
}

export function signProductRequest(body, timestamp, secret) {
  if (!secret || !/^\d{10}$/.test(String(timestamp))) throw new Error('Invalid internal signing settings');
  return `v1=${createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest('hex')}`;
}

export function verifyProductRequest(body, timestamp, signature, secret, now = Math.floor(Date.now() / 1000)) {
  if (!secret || !/^\d{10}$/.test(timestamp ?? '') || !/^v1=[0-9a-f]{64}$/.test(signature ?? '')) return false;
  if (Math.abs(now - Number(timestamp)) > 300) return false;
  return safeEquals(signProductRequest(body, timestamp, secret), signature);
}

export const hashState = (value) => createHash('sha256').update(value).digest('hex');
export const randomState = () => randomBytes(24).toString('base64url');

function tokenKey() {
  const key = Buffer.from(process.env.SLACK_TOKEN_ENCRYPTION_KEY ?? '', 'base64');
  if (key.length !== 32) throw new Error('SLACK_TOKEN_ENCRYPTION_KEY must decode to 32 bytes');
  return key;
}

export function encryptToken(token) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64url')}:${cipher.getAuthTag().toString('base64url')}:${ciphertext.toString('base64url')}`;
}

export function decryptToken(envelope) {
  const [version, iv, tag, ciphertext] = String(envelope).split(':');
  if (version !== 'v1' || !iv || !tag || !ciphertext) throw new Error('Invalid token envelope');
  const decipher = createDecipheriv('aes-256-gcm', tokenKey(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8');
}

export const escapeSlack = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function validateNotification(input, batonAppOrigin) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const team = /^T[A-Z0-9]{8,}$/;
  const user = /^[UW][A-Z0-9]{8,}$/;
  if (!input || input.product !== 'baton' || !uuid.test(input.eventId) || !uuid.test(input.projectId) ||
      !uuid.test(input.taskId) || !team.test(input.teamId) ||
      !['task.created', 'task.assigned', 'task.reminder.due'].includes(input.eventType) ||
      !['channel', 'dm'].includes(input.destination)) return null;
  if (input.destination === 'dm' && !user.test(input.slackUserId)) return null;
  if (input.destination === 'channel' && input.slackUserId !== undefined) return null;
  if (input.title !== undefined && (input.destination !== 'dm' || typeof input.title !== 'string' || input.title.length > 160)) return null;
  const expected = `${batonAppOrigin.replace(/\/$/, '')}/tasks/${input.taskId}`;
  if (input.taskUrl !== expected) return null;
  return input;
}

export function taskMessage(input) {
  const label = { 'task.created': 'Task created', 'task.assigned': 'Task assigned', 'task.reminder.due': 'Task reminder due' }[input.eventType];
  const title = input.destination === 'dm' && input.title ? ` · ${escapeSlack(input.title)}` : '';
  return `${label} · ${input.taskId.slice(0, 8)}${title}\n${input.taskUrl}`;
}
