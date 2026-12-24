// Aplicativo de desktop: serve o conteúdo offline (android-app/www) e usa a placa de vídeo mais forte.
const { app, BrowserWindow, Menu, protocol, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = app.isPackaged ? path.join(process.resourcesPath, 'www') : path.join(__dirname, '..', 'android-app', 'www');
const ORIGIN = 'app://sangi3d';
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary',
};

// Em notebook com dois vídeos, usa o dedicado.
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

async function serve(request) {
  let name = decodeURIComponent(new URL(request.url).pathname);
  // Endereços sem extensão são telas do launcher.
  if (name === '/' || !path.basename(name).includes('.')) name = '/index.html';
  const file = path.join(ROOT, name);
  if (!file.startsWith(ROOT + path.sep)) return new Response('', { status: 403 });
  try {
    const body = await fs.promises.readFile(file);
    return new Response(body, { headers: { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream' } });
  } catch {
    return new Response('', { status: 404 });
  }
}

function createWindow() {
  const win = new BrowserWindow({ width: 1600, height: 900, show: false, backgroundColor: '#14121c', title: 'Sangi3D' });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); event.preventDefault(); }
    if (input.alt && input.key === 'ArrowLeft') win.webContents.navigationHistory.goBack();
  });
  const external = (url) => { if (/^https?:/.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(ORIGIN)) return { action: 'allow' };
    external(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(ORIGIN)) { event.preventDefault(); external(url); }
  });
  win.loadURL(`${ORIGIN}/`);
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  protocol.handle('app', serve);
  createWindow();
});
app.on('window-all-closed', () => app.quit());
