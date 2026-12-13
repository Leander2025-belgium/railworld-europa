// Vertelt de game dat ze in de desktop-schil draait (src/platform/platform.js leest globalThis.__RW_HOST). Geen extra rechten.
const { contextBridge } = require('electron');
const os = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux';
contextBridge.exposeInMainWorld('__RW_HOST', { kind: 'electron', os, version: process.versions.electron, appVersion: process.env.RW_APP_VERSION || '9.0' });
