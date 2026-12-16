import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import * as store from './store.mjs';
import { decryptToken, encryptToken, hashState, randomState, signProductRequest,
  taskMessage, validateNotification, verifyProductRequest, verifySlackRequest } from './security.mjs';

const { Pool } = pg;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const team = /^T[A-Z0-9]{8,}$/;
const user = /^[UW][A-Z0-9]{8,}$/;
const channel = /^[CG][A-Z0-9]{8,}$/;
const scopes = ['chat:write', 'commands', 'channels:read', 'groups:read', 'im:write'];

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function httpsUrl(value, label) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash) throw new Error(`${label} must be HTTPS`);
  return url;
}

function parseJson(body) {
  try { return JSON.parse(body.toString('utf8')); }
  catch { throw new HttpError(400, 'Invalid JSON'); }
}

export function configFromEnv(env = process.env) {
  const required = ['DATABASE_URL', 'SLACK_PUBLIC_ORIGIN', 'SLACK_CLIENT_ID', 'SLACK_CLIENT_SECRET',
    'SLACK_SIGNING_SECRET', 'SLACK_TOKEN_ENCRYPTION_KEY', 'SLACK_OPERATOR_TOKEN',
    'SLACK_BATON_SECRET', 'SLACK_BATON_ADAPTER_URL', 'SLACK_BATON_BINDING_URL', 'BATON_APP_ORIGIN'];
  for (const name of required) if (!env[name]) throw new Error(`${name} is required`);
  const publicUrl = httpsUrl(env.SLACK_PUBLIC_ORIGIN, 'SLACK_PUBLIC_ORIGIN');
  if (publicUrl.pathname !== '/' || publicUrl.search) throw new Error('SLACK_PUBLIC_ORIGIN must be an origin');
  const publicOrigin = publicUrl.origin;
  const adapterUrl = httpsUrl(env.SLACK_BATON_ADAPTER_URL, 'SLACK_BATON_ADAPTER_URL').toString();
  const bindingUrl = httpsUrl(env.SLACK_BATON_BINDING_URL, 'SLACK_BATON_BINDING_URL').toString();
  const batonUrl = httpsUrl(env.BATON_APP_ORIGIN, 'BATON_APP_ORIGIN');
  if (batonUrl.pathname !== '/' || batonUrl.search) throw new Error('BATON_APP_ORIGIN must be an origin');
  const batonAppOrigin = batonUrl.origin;
  if (Buffer.from(env.SLACK_TOKEN_ENCRYPTION_KEY, 'base64').length !== 32) throw new Error('Invalid token encryption key');
  return { ...env, publicOrigin, adapterUrl, bindingUrl, batonAppOrigin, redirectUri: `${publicOrigin}/slack/oauth/callback` };
}

const equal = (left, right) => {
  const a = Buffer.from(left ?? ''); const b = Buffer.from(right ?? '');
  return a.length === b.length && timingSafeEqual(a, b);
};

async function readBody(req, max = 8192) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new HttpError(413, 'Request too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function json(res, status, value, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(value));
}

function text(res, status, value) {
  res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end(value);
}

function operator(req, config) {
  const expected = `Bearer ${config.SLACK_OPERATOR_TOKEN}`;
  if (!equal(req.headers.authorization, expected)) throw new HttpError(401, 'Operator authentication required');
}

async function slackApi(method, params, token, fetchImpl, timeoutMs = 8000) {
  const response = await fetchImpl(`https://slack.com/api/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: new URLSearchParams(params), redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new HttpError(502, `Slack ${method} unavailable`);
  return response.json();
}

export function createHandler({ pool, config, db = store, fetchImpl = fetch }) {
  return async (req, res) => {
    try {
      const url = new URL(req.url, config.publicOrigin);
      const route = `${req.method} ${url.pathname}`;
      if (route === 'GET /health') {
        await pool.query('SELECT 1');
        return json(res, 200, { status: 'ok' });
      }
      if (route === 'POST /admin/install') {
        operator(req, config);
        const state = randomState();
        await db.createState(pool, hashState(state));
        const install = new URL('https://slack.com/oauth/v2/authorize');
        install.searchParams.set('client_id', config.SLACK_CLIENT_ID);
        install.searchParams.set('scope', scopes.join(','));
        install.searchParams.set('redirect_uri', config.redirectUri);
        install.searchParams.set('state', state);
        return json(res, 200, { installUrl: install.toString(), expiresInSeconds: 600 });
      }
      if (route === 'GET /slack/oauth/callback') {
        const state = url.searchParams.get('state'); const code = url.searchParams.get('code');
        if (!state || !code || !await db.consumeState(pool, hashState(state))) throw new HttpError(403, 'Installation state invalid');
        const reply = await slackApi('oauth.v2.access', {
          client_id: config.SLACK_CLIENT_ID, client_secret: config.SLACK_CLIENT_SECRET,
          redirect_uri: config.redirectUri, code,
        }, null, fetchImpl);
        const granted = new Set(reply.scope?.split(',') ?? []);
        if (!reply.ok || !reply.access_token || !team.test(reply.team?.id ?? '') || !scopes.every(scope => granted.has(scope))) {
          throw new HttpError(502, 'Slack installation could not be verified');
        }
        await db.saveInstall(pool, reply.team.id, encryptToken(reply.access_token), reply.bot_user_id ?? null);
        return text(res, 200, 'Celladore Slack installed. Configure a project channel before enabling a product.');
      }
      if (route === 'POST /admin/channels') {
        operator(req, config);
        const body = parseJson(await readBody(req));
        if (body.product !== 'baton' || !uuid.test(body.projectId ?? '') || !team.test(body.teamId ?? '') ||
            !channel.test(body.channelId ?? '') || typeof body.enabled !== 'boolean') throw new HttpError(400, 'Invalid channel configuration');
        const install = await db.getInstall(pool, body.teamId);
        if (!install) throw new HttpError(404, 'Slack workspace not installed');
        const info = await slackApi('conversations.info', { channel: body.channelId }, decryptToken(install.bot_token_ciphertext), fetchImpl);
        const selected = info.channel;
        if (!info.ok || selected?.id !== body.channelId || !selected.is_member || selected.is_archived ||
            selected.is_shared || selected.is_ext_shared || selected.is_org_shared || selected.is_im || selected.is_mpim) {
          throw new HttpError(422, 'Select a local channel joined by the Celladore app');
        }
        if (!await db.saveChannel(pool, body.product, body.projectId, body.teamId, body.channelId, body.enabled)) {
          throw new HttpError(409, 'Channel already belongs to another project');
        }
        const payload = Buffer.from(JSON.stringify({ product: body.product, projectId: body.projectId,
          teamId: body.teamId, channelId: body.channelId, enabled: body.enabled }));
        const timestamp = String(Math.floor(Date.now() / 1000));
        const synced = await fetchImpl(config.bindingUrl, { method: 'POST', body: payload,
          headers: { 'content-type': 'application/json', 'x-celladore-timestamp': timestamp,
            'x-celladore-signature': signProductRequest(payload, timestamp, config.SLACK_BATON_SECRET) },
          redirect: 'error', signal: AbortSignal.timeout(3000) });
        if (!synced.ok) throw new HttpError(502, 'Baton channel mirror unavailable; retry the same configuration');
        return json(res, 200, { product: body.product, projectId: body.projectId, channelId: body.channelId, enabled: body.enabled });
      }
      if (route === 'GET /admin/delivery-problems') {
        operator(req, config);
        return json(res, 200, { deliveries: await db.listDeliveryProblems(pool) });
      }
      if (route === 'POST /slack/commands') {
        const body = await readBody(req);
        if (!verifySlackRequest(body, req.headers['x-slack-request-timestamp'], req.headers['x-slack-signature'], config.SLACK_SIGNING_SECRET)) {
          throw new HttpError(401, 'Invalid Slack request');
        }
        const form = new URLSearchParams(body.toString('utf8'));
        const teamId = form.get('team_id') ?? ''; const slackUserId = form.get('user_id') ?? '';
        const channelId = form.get('channel_id') ?? ''; const commandText = (form.get('text') ?? '').trim();
        if (!team.test(teamId) || !user.test(slackUserId) || !channel.test(channelId)) throw new HttpError(400, 'Invalid Slack identity');
        if (!/^baton(?:\s|$)/i.test(commandText)) return json(res, 200, { response_type: 'ephemeral', text: 'Use /celladore baton <action>. Sluice and Docket are not enabled yet.' });
        const mapping = await db.getCommandChannel(pool, teamId, channelId);
        if (!mapping || mapping.product !== 'baton') return json(res, 200, { response_type: 'ephemeral', text: 'This channel is not enabled for Baton.' });
        const payload = Buffer.from(JSON.stringify({ teamId, slackUserId, channelId, projectId: mapping.project_id,
          text: commandText.replace(/^baton\s*/i, ''), commandId: form.get('trigger_id') ?? null }));
        const timestamp = String(Math.floor(Date.now() / 1000));
        const response = await fetchImpl(config.adapterUrl, {
          method: 'POST', headers: { 'content-type': 'application/json', 'x-celladore-timestamp': timestamp,
            'x-celladore-signature': signProductRequest(payload, timestamp, config.SLACK_BATON_SECRET) },
          body: payload, redirect: 'error', signal: AbortSignal.timeout(2200),
        });
        if (!response.ok) throw new HttpError(502, 'Baton is temporarily unavailable');
        const answer = await response.json();
        return json(res, 200, { response_type: 'ephemeral', text: typeof answer.text === 'string' ? answer.text.slice(0, 3000) : 'Baton did not return a response.' });
      }
      if (route === 'POST /internal/notifications') {
        const body = await readBody(req);
        if (!verifyProductRequest(body, req.headers['x-celladore-timestamp'], req.headers['x-celladore-signature'], config.SLACK_BATON_SECRET)) {
          throw new HttpError(401, 'Invalid product request');
        }
        const notification = validateNotification(parseJson(body), config.batonAppOrigin);
        if (!notification) throw new HttpError(400, 'Invalid notification');
        const payloadHash = createHash('sha256').update(body).digest('hex');
        const existing = await db.getEventDelivery(pool, 'baton', notification.eventId,
          notification.destination, notification.slackUserId);
        if (existing?.payload_hash !== undefined && existing.payload_hash !== payloadHash) {
          throw new HttpError(409, 'Event ID already used with different content');
        }
        if (existing?.state === 'accepted') {
          return json(res, 200, { accepted: true, channel: existing.provider_channel, ts: existing.provider_ts, replayed: true });
        }
        const install = await db.getInstall(pool, notification.teamId);
        const mapping = await db.getProjectChannel(pool, 'baton', notification.projectId, notification.teamId);
        if (!install || !mapping || (notification.destination === 'channel' && !mapping.enabled)) throw new HttpError(409, 'Destination not enabled');
        const destinationKey = notification.destination === 'channel' ? `channel:${mapping.channel_id}` : `dm:${notification.slackUserId}`;
        if (existing && existing.destination_key !== destinationKey) throw new HttpError(409, 'Destination changed; reconcile the earlier delivery');
        const token = decryptToken(install.bot_token_ciphertext);
        let destination = notification.destination === 'channel' ? mapping.channel_id : notification.slackUserId;
        if (notification.destination === 'dm') {
          const opened = await slackApi('conversations.open', { users: notification.slackUserId }, token, fetchImpl);
          if (!opened.ok || !/^D[A-Z0-9]{8,}$/.test(opened.channel?.id ?? '')) {
            throw new HttpError(502, 'Slack direct message unavailable');
          }
          destination = opened.channel.id;
        }
        const prior = await db.beginDelivery(pool, 'baton', notification.eventId, destinationKey, payloadHash);
        if (prior.state === 'accepted') return json(res, 200, { accepted: true, channel: prior.provider_channel, ts: prior.provider_ts, replayed: true });
        if (prior.state === 'conflict') throw new HttpError(409, 'Event ID already used with different content');
        if (prior.state !== 'claimed') throw new HttpError(409, 'Delivery requires operator reconciliation');
        try {
          const response = await fetchImpl('https://slack.com/api/chat.postMessage', {
            method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
            body: JSON.stringify({ channel: destination, text: taskMessage(notification), unfurl_links: false,
              unfurl_media: false, link_names: false, parse: 'none' }),
            redirect: 'error', signal: AbortSignal.timeout(8000),
          });
          if (response.status === 429 || response.status >= 500) {
            await db.finishDelivery(pool, 'baton', notification.eventId, destinationKey,
              response.status === 429 ? 'pending' : 'ambiguous', null, null, `http_${response.status}`);
            const retry = Math.min(3600, Math.max(1, Number(response.headers.get('retry-after')) || 30));
            return json(res, response.status === 429 ? 503 : 409,
              { error: response.status === 429 ? 'Slack rate limited' : 'Delivery requires operator reconciliation' },
              response.status === 429 ? { 'retry-after': String(retry) } : {});
          }
          if (!response.ok) {
            await db.finishDelivery(pool, 'baton', notification.eventId, destinationKey, 'failed', null, null, `http_${response.status}`);
            throw new HttpError(502, 'Slack rejected the delivery');
          }
          const reply = await response.json();
          if (!reply.ok || !reply.ts) {
            await db.finishDelivery(pool, 'baton', notification.eventId, destinationKey, 'failed', null, null, 'slack_rejected');
            throw new HttpError(502, 'Slack rejected the delivery');
          }
          await db.finishDelivery(pool, 'baton', notification.eventId, destinationKey, 'accepted', reply.channel ?? destination, reply.ts);
          return json(res, 200, { accepted: true, channel: reply.channel ?? destination, ts: reply.ts });
        } catch (error) {
          if (!(error instanceof HttpError)) await db.finishDelivery(pool, 'baton', notification.eventId, destinationKey, 'ambiguous', null, null, 'delivery_uncertain');
          throw error;
        }
      }
      throw new HttpError(404, 'Not found');
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500;
      if (status >= 500) console.error('[slack-gateway] request failed', { status, error: error instanceof HttpError ? error.message : 'internal_failure' });
      if (!res.headersSent) json(res, status, { error: status >= 500 ? 'Gateway unavailable' : error.message });
    }
  };
}

async function main() {
  const config = configFromEnv();
  const pool = new Pool({ connectionString: config.DATABASE_URL, connectionTimeoutMillis: 5000 });
  await store.migrate(pool);
  const server = createServer(createHandler({ pool, config }));
  server.listen(Number(config.PORT ?? 8080), '0.0.0.0');
  const stop = () => server.close(() => void pool.end());
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => { console.error('[slack-gateway] startup failed'); process.exitCode = 1; });
}
