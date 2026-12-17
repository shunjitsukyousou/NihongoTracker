import { app, BrowserWindow, dialog, Menu, screen, session, shell } from 'electron';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LocalServer, getDataFolder } from './server.mjs';

const sourceFolder = path.dirname(fileURLToPath(import.meta.url));
const dataFolder = getDataFolder();
const windowFolder = path.join(dataFolder, 'window');
const windowStateFile = path.join(windowFolder, 'position.json');
// The AniList sign-in page goes back to the app, so it must open in the app window.
const IN_APP_HOSTS = new Set(['anilist.co']);
const ALLOWED_PERMISSIONS = new Set([
  'clipboard-read',
  'clipboard-sanitized-write',
  'fullscreen',
  'notifications',
]);

const SETTINGS_TEMPLATE = `# NihongoTracker settings. Remove the # at the start of a line to use it.
# Save this file and open the app again to apply changes.

# More results in game search: https://api-docs.igdb.com/#account-creation
# IGDB_CLIENT_ID=
# IGDB_CLIENT_SECRET=

# YouTube video details: https://console.cloud.google.com/apis/library/youtube.googleapis.com
# YOUTUBE_API_KEY=

# A higher limit for book search
# GOOGLE_BOOKS_API_KEY=

# AniList account sync: https://anilist.co/settings/developer
# Redirect URL: http://localhost:3000/api/anilist/oauth/callback
# ANILIST_CLIENT_ID=
# ANILIST_CLIENT_SECRET=
`;

// Chromium keeps its own files here, next to the data of the server.
mkdirSync(windowFolder, { recursive: true });
app.setPath('userData', windowFolder);
app.setAppUserModelId('app.nihongotracker.desktop');

let window = null;
let server = null;
let appUrl = null;
let quitting = false;

function serverFolder() {
  // From the source folder, the app uses the repository itself.
  return app.isPackaged
    ? path.join(process.resourcesPath, 'server')
    : path.resolve(sourceFolder, '../..');
}

function nodePath() {
  const bundled = path.join(
    serverFolder(),
    'node',
    process.platform === 'win32' ? 'node.exe' : 'node'
  );
  return app.isPackaged ? bundled : (process.env.NODE_PROGRAM ?? 'node');
}

function readWindowState() {
  const fallback = { width: 1280, height: 860 };
  try {
    const state = JSON.parse(readFileSync(windowStateFile, 'utf8'));
    // The screen of the last session can be disconnected.
    const isVisible = screen.getAllDisplays().some(({ workArea }) =>
      state.x < workArea.x + workArea.width - 100 &&
      state.x + state.width > workArea.x + 100 &&
      state.y >= workArea.y - 20 &&
      state.y < workArea.y + workArea.height - 100
    );
    return isVisible
      ? state
      : { ...fallback, maximized: state.maximized };
  } catch {
    return fallback;
  }
}

function saveWindowState() {
  if (!window || window.isDestroyed()) return;
  const state = { ...window.getNormalBounds(), maximized: window.isMaximized() };
  try {
    writeFileSync(windowStateFile, JSON.stringify(state));
  } catch {
    // The position is not important enough for an error message.
  }
}

const isAppUrl = (url) => Boolean(appUrl) && URL.parse(url)?.origin === appUrl;

function openOutside(url) {
  const protocol = URL.parse(url)?.protocol;
  if (protocol === 'https:' || protocol === 'http:') void shell.openExternal(url);
}

function protectContents(contents) {
  contents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) {
      return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true } };
    }
    openOutside(url);
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event) => {
    const host = URL.parse(event.url)?.hostname ?? '';
    if (isAppUrl(event.url) || IN_APP_HOSTS.has(host)) return;
    event.preventDefault();
    openOutside(event.url);
  });
}

/** Electron shows no question for unsaved changes by itself, so the window would not close. */
function confirmUnsavedChanges(event) {
  const choice = dialog.showMessageBoxSync(window, {
    type: 'question',
    message: 'Leave without saving?',
    detail: 'Your changes on this page are not saved.',
    buttons: ['Leave', 'Stay'],
    defaultId: 1,
    cancelId: 1,
  });
  if (choice === 0) event.preventDefault();
}

async function setStatus(text) {
  if (!window || window.isDestroyed() || appUrl) return;
  await window.webContents
    .executeJavaScript(`setStatus(${JSON.stringify(text)})`)
    .catch(() => undefined);
}

async function showLoading() {
  appUrl = null;
  await window.loadFile(path.join(sourceFolder, 'loading.html'));
}

function openSettings() {
  if (!existsSync(server.settingsFile)) {
    writeFileSync(server.settingsFile, SETTINGS_TEMPLATE.replaceAll('\n', '\r\n'));
  }
  void shell.openPath(server.settingsFile);
}

async function showProblem(message, detail) {
  const { response } = await dialog.showMessageBox(window, {
    type: 'error',
    message,
    detail: detail.trim().slice(-900),
    buttons: ['Try again', 'Open log', 'Quit'],
    defaultId: 0,
    cancelId: 2,
  });
  if (response === 0) return startApp();
  if (response === 1) await shell.openPath(server.logFile);
  app.quit();
  return undefined;
}

async function startApp() {
  await showLoading();
  try {
    const url = await server.start();
    if (quitting) return;
    appUrl = new URL(url).origin;
    await window.loadURL(url);
  } catch (error) {
    if (quitting) return;
    await showProblem(
      'NihongoTracker could not start.',
      `${error.message}\n\n${server.logTail}`
    );
  }
}

function createMenu() {
  const go = (offset) => () => {
    const { navigationHistory } = window.webContents;
    if (navigationHistory.canGoToOffset(offset)) navigationHistory.goToOffset(offset);
  };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'File',
        submenu: [
          { label: 'Settings file', click: openSettings },
          { label: 'Data folder', click: () => void shell.openPath(dataFolder) },
          { label: 'Server log', click: () => void shell.openPath(server.logFile) },
          { type: 'separator' },
          { role: 'quit' },
        ],
      },
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          { label: 'Back', accelerator: 'Alt+Left', click: go(-1) },
          { label: 'Forward', accelerator: 'Alt+Right', click: go(1) },
          { role: 'reload' },
          { type: 'separator' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { role: 'togglefullscreen' },
          { type: 'separator' },
          { role: 'toggleDevTools' },
        ],
      },
    ])
  );
}

async function main() {
  session.defaultSession.setPermissionRequestHandler((contents, permission, callback) => {
    callback(isAppUrl(contents.getURL()) && ALLOWED_PERMISSIONS.has(permission));
  });

  server = new LocalServer({
    serverFolder: serverFolder(),
    dataFolder,
    nodePath: nodePath(),
    onStatus: (status) => void setStatus(status),
    onCrash: (code) => {
      if (quitting) return;
      void showProblem(
        'The NihongoTracker server stopped.',
        `Exit code: ${code}\n\n${server.logTail}`
      );
    },
  });

  const { maximized, ...bounds } = readWindowState();
  window = new BrowserWindow({
    ...bounds,
    minWidth: 420,
    minHeight: 480,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#000000',
    icon: path.join(sourceFolder, '../assets/icon.png'),
  });
  window.once('ready-to-show', () => {
    if (maximized) window.maximize();
    window.show();
  });
  window.on('close', saveWindowState);
  window.webContents.on('will-prevent-unload', confirmUnsavedChanges);
  createMenu();
  await startApp();
}

app.on('web-contents-created', (_event, contents) => protectContents(contents));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window || window.isDestroyed()) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', (event) => {
    if (quitting) return;
    // The database must close before the app ends.
    event.preventDefault();
    quitting = true;
    Promise.resolve(server?.stop()).finally(() => app.exit());
  });
  void app.whenReady().then(main);
}
