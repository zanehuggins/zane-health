import * as BunnySDK from 'npm:@bunny.net/edgescript-sdk@0.12.1';
import { connect } from 'npm:@bunny.net/database-client';

const db = connect();
const allowedOrigin = 'https://zanehuggins.github.io';
const cors = { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Cache-Control': 'no-store', 'Vary': 'Origin' };
const json = (body, status = 200) => Response.json(body, { status, headers: cors });
const fail = (message, status) => json({ error: message }, status);
let initialized;
function initialize() {
  return initialized ||= db.prepare('CREATE TABLE IF NOT EXISTS activity_archive (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, version INTEGER NOT NULL)').run();
}
function sameSecret(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
BunnySDK.net.http.serve(async request => {
  const origin = request.headers.get('Origin');
  if (origin && origin !== allowedOrigin) return fail('Origin not allowed', 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (new URL(request.url).pathname !== '/activity') return fail('Not found', 404);
  const password = Deno.env.get('ACTIVITY_PASSWORD');
  if (!password || !sameSecret(request.headers.get('Authorization')?.replace(/^Bearer /, '') || '', password)) return fail('Unauthorized', 401);
  try {
    await initialize();
    if (request.method === 'GET') {
      const row = await db.prepare('SELECT payload, version FROM activity_archive WHERE id = 1').first();
      return json(row ? { archive: JSON.parse(row.payload), version: row.version } : { archive: null, version: 0 });
    }
    if (request.method !== 'PUT') return fail('Method not allowed', 405);
    if (Number(request.headers.get('Content-Length') || 0) > 4_000_000) return fail('Archive too large', 413);
    const payload = await request.json().catch(() => null);
    const archive = payload?.archive;
    const version = payload?.version;
    if (!archive || archive.schema !== 'zane-workout-archive-v1' || !Array.isArray(archive.workouts) || !Array.isArray(archive.raw) || !Number.isInteger(version) || version < 0) return fail('Invalid archive', 400);
    const serialized = JSON.stringify(archive);
    if (serialized.length > 4_000_000) return fail('Archive too large', 413);
    if (version === 0) {
      const current = await db.prepare('SELECT version FROM activity_archive WHERE id = 1').first();
      if (current) return fail('Archive changed; reload before saving', 409);
      try { await db.prepare('INSERT INTO activity_archive (id, payload, version) VALUES (1, ?, 1)').bind(serialized).run(); }
      catch { return fail('Archive changed; reload before saving', 409); }
      return json({ version: 1 });
    }
    const result = await db.prepare('UPDATE activity_archive SET payload = ?, version = version + 1 WHERE id = 1 AND version = ? RETURNING version').bind(serialized, version).first();
    return result ? json({ version: result.version }) : fail('Archive changed; reload before saving', 409);
  } catch (error) {
    console.error('Activity API error', error);
    return fail('Database unavailable', 503);
  }
});
