// Vertelt de game dat ze in de desktopapp draait (src/platform/platform.js en de poort in index.html lezen globalThis.__RW_HOST).
// Geen extra rechten: het sessietoken blijft in het hoofdproces.
const { contextBridge, ipcRenderer } = require('electron');
const arg = (k) => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux';
contextBridge.exposeInMainWorld('__RW_HOST', { kind: 'electron', os, version: process.versions.electron, appVersion: arg('rw-version') || null, server: arg('rw-server') || '',
  systemMemoryGB: Number(arg('rw-mem-gb')) || null, memory: () => ipcRenderer.invoke('rw:mem') }); // RC2: procesgeheugen (alleen lezen)
