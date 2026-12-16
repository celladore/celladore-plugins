export async function migrate(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS slack_oauth_states (
      state_hash TEXT PRIMARY KEY,
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ
    );
    CREATE TABLE IF NOT EXISTS slack_installations (
      team_id TEXT PRIMARY KEY,
      bot_token_ciphertext TEXT NOT NULL,
      bot_user_id TEXT,
      installed_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS slack_channels (
      product TEXT NOT NULL CHECK (product IN ('baton')),
      project_id UUID NOT NULL,
      team_id TEXT NOT NULL REFERENCES slack_installations(team_id) ON DELETE CASCADE,
      channel_id TEXT NOT NULL,
      enabled BOOLEAN NOT NULL DEFAULT false,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (product, project_id),
      UNIQUE (team_id, channel_id)
    );
    CREATE TABLE IF NOT EXISTS slack_deliveries (
      product TEXT NOT NULL CHECK (product IN ('baton')),
      event_id UUID NOT NULL,
      destination_key TEXT NOT NULL,
      payload_hash TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('pending', 'sending', 'accepted', 'failed', 'ambiguous')),
      provider_channel TEXT,
      provider_ts TEXT,
      last_error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (product, event_id, destination_key)
    );
    CREATE INDEX IF NOT EXISTS slack_deliveries_state_idx ON slack_deliveries(state, created_at);
  `);
}

export async function createState(pool, stateHash) {
  await pool.query(`DELETE FROM slack_oauth_states WHERE expires_at < now() - interval '1 day'`);
  await pool.query(`INSERT INTO slack_oauth_states (state_hash, expires_at)
    VALUES ($1, now() + interval '10 minutes')`, [stateHash]);
}

export async function consumeState(pool, stateHash) {
  const result = await pool.query(`UPDATE slack_oauth_states SET consumed_at = now()
    WHERE state_hash = $1 AND consumed_at IS NULL AND expires_at > now() RETURNING state_hash`, [stateHash]);
  return result.rowCount === 1;
}

export async function saveInstall(pool, teamId, encryptedToken, botUserId) {
  await pool.query(`INSERT INTO slack_installations (team_id, bot_token_ciphertext, bot_user_id)
    VALUES ($1, $2, $3) ON CONFLICT (team_id) DO UPDATE SET
      bot_token_ciphertext = EXCLUDED.bot_token_ciphertext,
      bot_user_id = EXCLUDED.bot_user_id, installed_at = now()`, [teamId, encryptedToken, botUserId]);
}

export async function getInstall(pool, teamId) {
  const result = await pool.query(`SELECT team_id, bot_token_ciphertext, bot_user_id
    FROM slack_installations WHERE team_id = $1`, [teamId]);
  return result.rows[0] ?? null;
}

export async function saveChannel(pool, product, projectId, teamId, channelId, enabled) {
  try { await pool.query(`INSERT INTO slack_channels (product, project_id, team_id, channel_id, enabled)
    VALUES ($1, $2, $3, $4, $5) ON CONFLICT (product, project_id) DO UPDATE SET
      team_id = EXCLUDED.team_id, channel_id = EXCLUDED.channel_id,
      enabled = EXCLUDED.enabled, updated_at = now()`, [product, projectId, teamId, channelId, enabled]); }
  catch (error) {
    if (error.code === '23505') return false;
    throw error;
  }
  return true;
}

export async function getEventDelivery(pool, product, eventId, destinationKind, slackUserId = null) {
  const result = await pool.query(`SELECT destination_key, payload_hash, state, provider_channel, provider_ts
    FROM slack_deliveries WHERE product = $1 AND event_id = $2 AND
      destination_key LIKE $3 ORDER BY created_at LIMIT 1`,
  [product, eventId, destinationKind === 'channel' ? 'channel:%' : `dm:${slackUserId}`]);
  return result.rows[0] ?? null;
}

export async function getCommandChannel(pool, teamId, channelId) {
  const result = await pool.query(`SELECT product, project_id FROM slack_channels
    WHERE team_id = $1 AND channel_id = $2 AND enabled = true`, [teamId, channelId]);
  return result.rows[0] ?? null;
}

export async function getProjectChannel(pool, product, projectId, teamId) {
  const result = await pool.query(`SELECT channel_id, enabled FROM slack_channels
    WHERE product = $1 AND project_id = $2 AND team_id = $3`, [product, projectId, teamId]);
  return result.rows[0] ?? null;
}

export async function beginDelivery(pool, product, eventId, destinationKey, payloadHash) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO slack_deliveries (product, event_id, destination_key, payload_hash, state)
      VALUES ($1, $2, $3, $4, 'pending') ON CONFLICT DO NOTHING`, [product, eventId, destinationKey, payloadHash]);
    const found = await client.query(`SELECT state, payload_hash, provider_channel, provider_ts FROM slack_deliveries
      WHERE product = $1 AND event_id = $2 AND destination_key = $3 FOR UPDATE`, [product, eventId, destinationKey]);
    const delivery = found.rows[0];
    if (delivery && delivery.payload_hash !== payloadHash) {
      await client.query('COMMIT');
      return { state: 'conflict' };
    }
    if (delivery?.state === 'pending') {
      await client.query(`UPDATE slack_deliveries SET state = 'sending', updated_at = now()
        WHERE product = $1 AND event_id = $2 AND destination_key = $3`, [product, eventId, destinationKey]);
      await client.query('COMMIT');
      return { state: 'claimed' };
    }
    await client.query('COMMIT');
    return delivery ?? { state: 'ambiguous' };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function finishDelivery(pool, product, eventId, destinationKey, state, channel = null, ts = null, error = null) {
  const result = await pool.query(`UPDATE slack_deliveries SET state = $4, provider_channel = $5,
    provider_ts = $6, last_error = $7, updated_at = now()
    WHERE product = $1 AND event_id = $2 AND destination_key = $3 AND state = 'sending'`,
  [product, eventId, destinationKey, state, channel, ts, error]);
  if (result.rowCount !== 1) throw new Error('Delivery changed state before completion');
}

export async function listDeliveryProblems(pool) {
  const result = await pool.query(`SELECT product, event_id, destination_key, state, last_error, created_at
    FROM slack_deliveries WHERE state IN ('failed', 'ambiguous') OR
      (state = 'sending' AND updated_at < now() - interval '10 minutes')
    ORDER BY created_at DESC LIMIT 100`);
  return result.rows;
}
