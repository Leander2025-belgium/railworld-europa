// Lokale opslag van de desktopclient (userData/rw-desktop.json, rechten 0600). Het sessietoken wordt met het besturingssysteem
// versleuteld (Electron safeStorage: DPAPI op Windows, libsecret/kwallet op Linux). Zonder sleutelbos op Linux blijft het alleen
// door bestandsrechten beschermd; dat wordt in de app gemeld.
'use strict';
const fs = require('node:fs'); const path = require('node:path'); const crypto = require('node:crypto');
class Store {
  constructor(dir, safe) { this.f = path.join(dir, 'rw-desktop.json'); this.safe = safe; this.d = {}; try { this.d = JSON.parse(fs.readFileSync(this.f, 'utf8')); } catch { }
    if (!this.d.clientId) { this.d.clientId = crypto.randomBytes(18).toString('base64url'); this.save(); } }
  save() { fs.mkdirSync(path.dirname(this.f), { recursive: true }); const t = this.f + '.tmp'; fs.writeFileSync(t, JSON.stringify(this.d, null, 1), { mode: 0o600 }); fs.renameSync(t, this.f); }
  get(k) { return this.d[k]; } set(k, v) { if (v === undefined) delete this.d[k]; else this.d[k] = v; this.save(); }
  get encrypted() { return !!(this.safe && this.safe.isEncryptionAvailable()); }
  setToken(tok) { if (!tok) return this.set('token', undefined); this.set('token', this.encrypted ? { enc: this.safe.encryptString(tok).toString('base64') } : { plain: tok }); }
  getToken() { const t = this.d.token; if (!t) return null; try { return t.enc ? this.safe.decryptString(Buffer.from(t.enc, 'base64')) : t.plain || null; } catch { return null; } }
}
module.exports = { Store };
