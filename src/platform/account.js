// 9.0 Accountvoorbereiding. Er is nog geen accountserver: iedere speler is een lokale gast met een willekeurige, lokaal
// opgeslagen id. Die id koppelt later (online versie) de lokale carrière en savegames aan een account, zonder dat er nu iets
// naar buiten gaat: deze module doet geen enkele netwerkaanvraag.
import { platformStorage } from './platform.js';

const KEY = 'rw.account';
export const ACCOUNTS_ENABLED = false; // 9.0: geen inloggen; de interface hieronder is de vaste vorm voor later

function uuid() { try { return crypto.randomUUID(); } catch { return 'g-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); } }

export class AccountService {
  constructor(storage = platformStorage()) { this.st = storage; }
  // altijd beschikbaar: het lokale gastprofiel (wordt bij de eerste vraag aangemaakt)
  current() {
    let a = null; try { a = JSON.parse(this.st.getItem(KEY) || 'null'); } catch { }
    if (!a || !a.id) { a = { id: uuid(), kind: 'guest', name: null, created: new Date().toISOString() }; try { this.st.setItem(KEY, JSON.stringify(a)); } catch { } }
    return a;
  }
  get signedIn() { return false; }
  async signIn() { throw new Error('Accounts zijn in RailWorld Europe 9.0 nog niet beschikbaar.'); }
  async signOut() { return false; }
}
