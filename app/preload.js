const { contextBridge } = require('electron');
const a = process.argv.find((x) => x.startsWith('--fbwg-cfg='));
let config = {}; try { config = JSON.parse(decodeURIComponent(a.slice(11))); } catch {}
contextBridge.exposeInMainWorld('fbwgHost', { config });
