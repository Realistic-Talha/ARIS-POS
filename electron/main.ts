const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

let backendProcess: import('child_process').ChildProcess | null = null;
let splashWindow: any = null;
let backendLastLogs = '';
let backendLastExit = '';
const OFFLINE_STORAGE_FILENAME = 'offline-storage.json';
let offlineStoragePath = '';
let offlineStorageCache: Record<string, string> | null = null;

function initializeOfflineStorage() {
  offlineStoragePath = path.join(app.getPath('userData'), OFFLINE_STORAGE_FILENAME);
}

function ensureOfflineStorageLoaded() {
  if (offlineStorageCache) {
    return;
  }

  try {
    if (!offlineStoragePath || !fs.existsSync(offlineStoragePath)) {
      offlineStorageCache = {};
      return;
    }

    const raw = fs.readFileSync(offlineStoragePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      offlineStorageCache = parsed as Record<string, string>;
      return;
    }
  } catch (error) {
    console.error('Failed to load offline storage file:', error);
  }

  offlineStorageCache = {};
}

function persistOfflineStorage() {
  if (!offlineStoragePath || !offlineStorageCache) {
    return;
  }

  try {
    const dir = path.dirname(offlineStoragePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const tempPath = `${offlineStoragePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(offlineStorageCache), 'utf8');
    fs.renameSync(tempPath, offlineStoragePath);
  } catch (error) {
    console.error('Failed to persist offline storage file:', error);
  }
}

function setupOfflineStorageIpc() {
  ipcMain.handle('offline-storage:get', (_event: unknown, key: unknown) => {
    ensureOfflineStorageLoaded();
    if (!offlineStorageCache || typeof key !== 'string') {
      return null;
    }

    return offlineStorageCache[key] ?? null;
  });

  ipcMain.handle('offline-storage:set', (_event: unknown, key: unknown, value: unknown) => {
    ensureOfflineStorageLoaded();
    if (!offlineStorageCache || typeof key !== 'string' || typeof value !== 'string') {
      return false;
    }

    offlineStorageCache[key] = value;
    persistOfflineStorage();
    return true;
  });

  ipcMain.handle('offline-storage:remove', (_event: unknown, key: unknown) => {
    ensureOfflineStorageLoaded();
    if (!offlineStorageCache || typeof key !== 'string') {
      return false;
    }

    delete offlineStorageCache[key];
    persistOfflineStorage();
    return true;
  });
}

function appendBackendLog(chunk: string) {
  const text = chunk.trim();
  if (!text) {
    return;
  }

  backendLastLogs = `${backendLastLogs}\n${text}`.slice(-3000);
}

function resolveSplashPath() {
  return path.join(__dirname, 'splash.html');
}

function resolveShopImagePath() {
  return path.join(__dirname, 'assets', 'shop.jpg');
}

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 800,
    height: 600,
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    frame: false,
    alwaysOnTop: true,
    transparent: false
  });

  const splashPath = resolveSplashPath();
  
  if (fs.existsSync(splashPath)) {
    // Load shop image if available
    const shopImagePath = resolveShopImagePath();
    let imageData = '';
    
    if (fs.existsSync(shopImagePath)) {
      const imageBuffer = fs.readFileSync(shopImagePath);
      imageData = 'data:image/jpeg;base64,' + imageBuffer.toString('base64');
    }

    splashWindow.loadFile(splashPath);
    
    // Send image data after window is ready
    splashWindow.webContents.on('did-finish-load', () => {
      if (imageData) {
        splashWindow.webContents.executeJavaScript(
          `(() => {
            localStorage.setItem('shopImageData', '${imageData}');
            const img = document.getElementById('shopImg');
            if (img) img.src = '${imageData}';
          })();`
        );
      }
      splashWindow.show();
    });
  }
}

function closeSplash() {
  if (splashWindow) {
    splashWindow.close();
    splashWindow = null;
  }
}

function resolveBackendEntry() {
  const candidates: string[] = [];

  if (app.isPackaged) {
    const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    const basePath = path.join(resourcesPath ?? '', 'backend', 'dist');
    candidates.push(path.join(basePath, 'main.js'));
    candidates.push(path.join(basePath, 'src', 'main.js'));
  } else {
    candidates.push(path.resolve(__dirname, '../../backend/dist/main.js'));
    candidates.push(path.resolve(__dirname, '../../backend/dist/src/main.js'));
  }

  const found = candidates.find((candidate) => fs.existsSync(candidate));
  return found ?? candidates[0];
}

function resolveBackendRoot() {
  if (app.isPackaged) {
    const resourcesPath = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    return path.join(resourcesPath ?? '', 'backend');
  }

  return path.resolve(__dirname, '../../backend');
}

function loadBackendEnv(backendRoot: string) {
  const envPath = path.join(backendRoot, '.env');
  const parsed: Record<string, string> = {};

  if (!fs.existsSync(envPath)) {
    return parsed;
  }

  const content = fs.readFileSync(envPath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const eqIndex = trimmed.indexOf('=');
    if (eqIndex < 1) {
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    parsed[key] = value;
  }

  return parsed;
}

function waitForBackendReady(port: string, timeoutMs = 120000): Promise<boolean> {
  return new Promise((resolve) => {
    const startedAt = Date.now();

    const check = () => {
      const req = http.get({ hostname: '127.0.0.1', port: Number(port), path: '/', timeout: 1500 }, (res: any) => {
        res.resume();
        resolve(true);
      });

      req.on('error', () => {
        if (Date.now() - startedAt >= timeoutMs) {
          resolve(false);
          return;
        }

        setTimeout(check, 500);
      });

      req.on('timeout', () => {
        req.destroy();
      });
    };

    check();
  });
}

function startBackend() {
  const backendEntry = resolveBackendEntry();
  const backendRoot = resolveBackendRoot();
  backendLastLogs = '';
  backendLastExit = '';

  if (!fs.existsSync(backendEntry)) {
    console.warn('Backend entry not found:', backendEntry);
    return null;
  }

  const fileEnv = loadBackendEnv(backendRoot);

  const backendEnv = {
    ...process.env,
    ...fileEnv,
    PORT: process.env.PORT || '3000',
    ELECTRON_RUN_AS_NODE: '1',
  };

  const spawnedProcess: import('child_process').ChildProcess = spawn(process.execPath, [backendEntry], {
    cwd: backendRoot,
    env: backendEnv,
    windowsHide: true,
    stdio: 'pipe',
  });

  spawnedProcess.stdout?.on('data', (data: Buffer) => {
    const output = data.toString();
    appendBackendLog(output);
    console.log(`[backend] ${output.trim()}`);
  });

  spawnedProcess.stderr?.on('data', (data: Buffer) => {
    const output = data.toString();
    appendBackendLog(output);
    console.error(`[backend] ${output.trim()}`);
  });

  spawnedProcess.on('error', (error: unknown) => {
    console.error('Failed to start backend process:', error);
  });

  spawnedProcess.on('exit', (code: number | null, signal: string | null) => {
    backendLastExit = `Backend exited (code=${code}, signal=${signal})`;
    console.error(backendLastExit);
  });

  backendProcess = spawnedProcess;
  return backendEnv.PORT;
}

function stopBackend() {
  if (!backendProcess) {
    return;
  }

  try {
    backendProcess.kill();
  } catch {
    // ignore shutdown errors
  }

  backendProcess = null;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: true,
      contextIsolation: false
    },
    show: false
  });

  // Depending on whether we're in dev or prod, load URL or file.
  if (process.env.NODE_ENV === 'development') {
    win.loadURL('http://localhost:5173');
    win.webContents.openDevTools();
  } else if (app.isPackaged) {
    win.loadFile(path.join(__dirname, '../renderer/index.html'));
  } else {
    // Local production fallback when running electron without packaging.
    win.loadFile(path.join(__dirname, '../frontend/dist/index.html'));
  }

  // Show main window and close splash when ready
  win.once('ready-to-show', () => {
    closeSplash();
    win.show();
  });

  return win;
}

app.whenReady().then(async () => {
  initializeOfflineStorage();
  setupOfflineStorageIpc();
  createSplash();

  const backendRoot = resolveBackendRoot();
  const backendPort = startBackend();
  if (!backendPort) {
    dialog.showErrorBox(
      'Backend Startup Failed',
      `The local backend could not be started.\n\nBackend root: ${backendRoot}\nEntry resolution failed.`
    );
    app.quit();
    return;
  }

  const ready = await waitForBackendReady(backendPort);
  if (!ready) {
    dialog.showErrorBox(
      'Backend Connection Failed',
      `Could not connect to local backend on port ${backendPort}.\n\nBackend root: ${backendRoot}\n${backendLastExit || 'Backend process is still running but not ready.'}\n\nRecent backend logs:\n${backendLastLogs || '(no logs captured)'}\n\nIf you are on Supabase Free plan, use the pooler connection string (usually port 6543) in backend/.env as DATABASE_URL.`
    );
    app.quit();
    return;
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  stopBackend();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  stopBackend();
});
