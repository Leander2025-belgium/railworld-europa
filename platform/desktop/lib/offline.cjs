// Offline licentie (Ed25519, uitgegeven door POST /api/licenses/offline). De client heeft alleen de publieke sleutel; die wordt
// bij de eerste geldige licentie vastgepind en daarna nooit stilzwijgend vervangen (een andere sleutel = weigeren).
'use strict';
const crypto = require('node:crypto');
function verifyOffline(publicKeyPem, token, { deviceId, now = Date.now() } = {}) {
  const m = /^rwl1\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(String(token || '')); if (!m) return { ok: false, reason: 'format' };
  let good = false; try { good = crypto.verify(null, Buffer.from('rwl1.' + m[1]), publicKeyPem, Buffer.from(m[2], 'base64url')); } catch { return { ok: false, reason: 'key' }; }
  if (!good) return { ok: false, reason: 'signature' };
  const p = JSON.parse(Buffer.from(m[1], 'base64url').toString()); if (p.exp * 1000 < now) return { ok: false, reason: 'expired', payload: p };
  if (deviceId && p.dev !== deviceId) return { ok: false, reason: 'device', payload: p }; return { ok: true, payload: p };
}
// nieuwe licentie van de server aannemen: handtekening met de vastgepinde sleutel (of eerste keer: met de meegeleverde sleutel)
function acceptOffline(state, resp, deviceId) {
  const key = state.pinnedKey || resp.publicKey; if (state.pinnedKey && resp.publicKey && resp.publicKey.trim() !== state.pinnedKey.trim()) return { ok: false, reason: 'key_changed' };
  const v = verifyOffline(key, resp.token, { deviceId }); if (!v.ok) return v;
  return { ok: true, state: { ...state, pinnedKey: key, offlineToken: resp.token } };
}
module.exports = { verifyOffline, acceptOffline };
