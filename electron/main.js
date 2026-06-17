const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');

const isDev = process.env.NODE_ENV === 'development';
let mainWindow = null;
let backendProcess = null;
let frontendServer = null;
let frontendPort = null;

// ─── Frontend HTTP Server (production only) ───────────────────────────────────
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.mjs':  'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif':  'image/gif',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.woff': 'font/woff',
  '.woff2':'font/woff2',
  '.ttf':  'font/ttf',
  '.json': 'application/json',
  '.map':  'application/json',
  '.webp': 'image/webp',
};

function startFrontendServer(distPath) {
  return new Promise((resolve) => {
    frontendServer = http.createServer((req, res) => {
      let urlPath = req.url.split('?')[0];
      if (urlPath === '/') urlPath = '/index.html';

      const filePath = path.join(distPath, urlPath);
      const ext = path.extname(filePath).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';

      fs.readFile(filePath, (err, data) => {
        if (err) {
          // SPA fallback — always serve index.html for unrecognised paths
          fs.readFile(path.join(distPath, 'index.html'), (e2, html) => {
            if (e2) { res.writeHead(404); res.end('Not found'); return; }
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(html);
          });
        } else {
          res.writeHead(200, { 'Content-Type': mimeType });
          res.end(data);
        }
      });
    });

    // Port 0 = OS picks a free port
    frontendServer.listen(0, '127.0.0.1', () => {
      frontendPort = frontendServer.address().port;
      console.log('[BioLens] Frontend server on port', frontendPort);
      resolve(frontendPort);
    });
  });
}

// ─── Backend Launcher ────────────────────────────────────────────────────────
function startBackend() {
  let cmd, args, opts;

  if (isDev) {
    const backendPath = path.join(__dirname, '..', 'backend');
    const venvPython = path.join(backendPath, 'venv', 'Scripts', 'python.exe');
    const pythonExe = fs.existsSync(venvPython) ? venvPython : (process.platform === 'win32' ? 'python' : 'python3');
    cmd = pythonExe;
    args = ['-m', 'uvicorn', 'api.main:app', '--port', '8765', '--host', '127.0.0.1'];
    opts = { cwd: backendPath, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONUNBUFFERED: '1' } };
  } else {
    const backendExe = path.join(process.resourcesPath, 'backend', 'backend.exe');
    cmd = backendExe;
    args = [];
    opts = { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PYTHONUNBUFFERED: '1' } };
  }

  backendProcess = spawn(cmd, args, opts);
  backendProcess.stdout.on('data', (d) => console.log('[Backend]', d.toString().trim()));
  backendProcess.stderr.on('data', (d) => console.error('[Backend]', d.toString().trim()));
  backendProcess.on('close', (code) => console.log('[Backend] exited', code));
}

// ─── Window Creation ─────────────────────────────────────────────────────────
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1600,
    height: 950,
    minWidth: 1200,
    minHeight: 700,
    frame: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#0d0d14',
      symbolColor: '#a78bfa',
      height: 32
    },
    backgroundColor: '#0d0d14',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
      webSecurity: false,
    },
    icon: path.join(__dirname, '..', 'assets', 'icon.png'),
    show: false
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  const startUrl = isDev
    ? 'http://localhost:5173'
    : `http://127.0.0.1:${frontendPort}`;

  console.log('[BioLens] loading:', startUrl);
  mainWindow.loadURL(startUrl);
  mainWindow.on('closed', () => { mainWindow = null; });
}

// ─── IPC Handlers ─────────────────────────────────────────────────────────────
ipcMain.handle('dialog:openFile', async (_, filters) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: filters || [
      { name: 'Structure Files', extensions: ['pdb', 'cif', 'mmcif', 'ent', 'pdbqt'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  if (result.canceled) return null;
  return result.filePaths.map(fp => ({
    path: fp,
    name: path.basename(fp),
    content: fs.readFileSync(fp, 'utf8')
  }));
});

ipcMain.handle('dialog:saveFile', async (_, defaultName, filters) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: defaultName,
    filters: filters || [{ name: 'PDF', extensions: ['pdf'] }]
  });
  return result.canceled ? null : result.filePath;
});

ipcMain.handle('fs:readFile', async (_, filePath) => {
  try { return fs.readFileSync(filePath, 'utf8'); } catch { return null; }
});

ipcMain.handle('fs:writeFile', async (_, filePath, content) => {
  try { fs.writeFileSync(filePath, content); return true; } catch { return false; }
});

ipcMain.handle('shell:openExternal', async (_, url) => shell.openExternal(url));
ipcMain.handle('app:getVersion', () => app.getVersion());
ipcMain.handle('app:getPath', (_, name) => app.getPath(name));

ipcMain.on('window:minimize', () => mainWindow?.minimize());
ipcMain.on('window:maximize', () => {
  if (mainWindow?.isMaximized()) mainWindow.restore();
  else mainWindow?.maximize();
});
ipcMain.on('window:close', () => mainWindow?.close());

// ─── App Lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  startBackend();

  if (!isDev) {
    const distPath = path.join(__dirname, '..', 'frontend', 'dist');
    await startFrontendServer(distPath);
  }

  // Give backend time to start (PyInstaller exe extracts on first run — needs a few seconds)
  const delay = isDev ? 500 : 5000;
  setTimeout(createWindow, delay);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (frontendServer) { frontendServer.close(); frontendServer = null; }
  if (backendProcess) { backendProcess.kill(); backendProcess = null; }
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (frontendServer) frontendServer.close();
  if (backendProcess) backendProcess.kill();
});

Menu.setApplicationMenu(null);
