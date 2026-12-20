// Start: MP_PORT (8096), MP_HOST (127.0.0.1), MP_ALLOWED_ORIGINS (komma-lijst; leeg = alleen localhost), MP_MAX_SESSIONS (50),
// MP_TRUST_PROXY (1 = achter de eigen nginx: client-IP uit X-Real-IP), MP_TRAINS (pad naar trains.json)
import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { startServer, loadTrains } from './server.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const s = await startServer({ port: +(process.env.MP_PORT || 8096), host: process.env.MP_HOST || '127.0.0.1', origins: (process.env.MP_ALLOWED_ORIGINS || '').split(','), maxSessions: +(process.env.MP_MAX_SESSIONS || 50), trustProxy: process.env.MP_TRUST_PROXY === '1', trains: loadTrains(process.env.MP_TRAINS || path.join(here, '../../data/trains.json')) });
console.log(`RailWorld multiplayer-alpha luistert op ${process.env.MP_HOST || '127.0.0.1'}:${s.port} (alleen lokaal/sandbox)`);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, async () => { await s.close(); process.exit(0); });
