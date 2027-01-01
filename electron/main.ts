import { app, BrowserWindow } from 'electron'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { createTray } from './tray'
import { startCursorFeed } from './cursor'
import { registerWindowControls, stayOnTop, watchScreenSpace } from './interaction'
import { registerActivity } from './activity'
import { startFocusTimer } from './focusTimer'
import { startMediaWatch } from './media'
import { startStats } from './stats'
import { startUpdates } from './updater'
import { keepOnScreen, savedPosition } from './windowState'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.mjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

// 🚧 Use ['ENV_NAME'] avoid vite:define plugin - Vite@2.x
export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, 'public') : RENDERER_DIST

let win: BrowserWindow | null

/**
 * Matches `appId` in electron-builder.json5, so Windows treats the running app and its Start menu shortcut
 * as one. It keeps the app's old name (DesktopBuddy, before 1.2), so earlier installs update in place.
 */
const APP_ID = 'com.jaineel.desktopbuddy'
if (process.platform === 'win32') app.setAppUserModelId(APP_ID)

// One buddy at a time: launching again (say, from the Start menu while it already started with Windows)
// just brings back the one that's running.
const isFirstInstance = app.requestSingleInstanceLock()
if (!isFirstInstance) {
  app.quit()
} else {
  app.on('second-instance', () => {
    win?.show()
    win?.focus()
  })
}

/**
 * Room for the buddy in the middle and the settings panel on either side, clear of a speech bubble
 * over the buddy. Tall enough that near the top or bottom of the screen, where part of the window is
 * off it, the panel still has most of its height. Empty space is click-through, so the extra size never
 * gets in the way, and the buddy stays in the middle, so a saved spot from a smaller window still fits.
 */
const WINDOW_SIZE = { width: 920, height: 1000 }

function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, 'icon.ico'),
    frame: false,
    ...WINDOW_SIZE,
    // Back where you left it; the very first time, the middle of the screen.
    ...savedPosition(WINDOW_SIZE),
    resizable: false,
    transparent: true,
    // On Windows, a tool window, like a desktop widget: no taskbar button to minimise it by accident, out
    // of Alt+Tab, still there after Show desktop (Win+D), and on every virtual desktop rather than just
    // the first. On a Mac, a plain borderless window without the shadow Macs give windows. Left to itself,
    // macOS keeps a window's top edge under the menu bar, which with the buddy in the middle of this one
    // rules out the top third of the screen, and ignores the first click on a window in the background,
    // so a drag wouldn't start while another app was in front.
    ...(process.platform === 'darwin'
      ? { hasShadow: false, enableLargerThanScreen: true, acceptFirstMouse: true }
      : { type: 'toolbar' }),
    minimizable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      // The only text box is the buddy's name, which wouldn't be in a dictionary anyway.
      spellcheck: false,
    },
  })

  // Not the constructor's `alwaysOnTop`, which uses the level that tucks it under the taskbar.
  // The renderer then applies your own setting.
  stayOnTop(win)

  // On a Mac it's on every desktop, but not on the spaces full-screen apps get to themselves, which is
  // how it steps aside for them there. Left to itself, Electron makes the app a regular one here, with a
  // Dock icon and a menu bar of its own; it's a menu bar app from launch (LSUIElement), so that's skipped.
  if (process.platform === 'darwin') {
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true })
  }

  // With no taskbar button there would be no way to get it back, so it never stays minimised
  // (by "minimise all", say).
  win.on('minimize', () => win?.restore())

  // Clicks pass through until the renderer sees the cursor over the buddy or the panel.
  win.setIgnoreMouseEvents(true, { forward: true })

  // The window only ever shows the buddy's own page: it never navigates elsewhere or opens new windows.
  // Links out (the download page) go through shell.openExternal in the main process instead.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    // win.loadFile('dist/index.html')
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }

  createTray(win, startUpdates(win), startFocusTimer(win))
  startCursorFeed(win)
  keepOnScreen(win)
  watchScreenSpace(win)
  startStats(win, startMediaWatch(win))
}

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

/**
 * Before 1.2 the app was called DesktopBuddy, and starting with Windows was set up for DesktopBuddy.exe,
 * which updating to Blimo replaces. If it was on, it's set up again for this one, so it stays on.
 */
function carryOverStartWithWindows() {
  if (process.platform !== 'win32' || !app.isPackaged) return
  const { openAtLogin, launchItems } = app.getLoginItemSettings()
  if (!openAtLogin && launchItems.some((item) => item.enabled && /DesktopBuddy\.exe"?$/i.test(item.path))) {
    app.setLoginItemSettings({ openAtLogin: true })
  }
}

app.whenReady().then(() => {
  if (!isFirstInstance) return
  carryOverStartWithWindows()
  // A menu bar app on a Mac, with no Dock icon (the installed app is set up that way from launch,
  // through LSUIElement in electron-builder.json5; this covers a development copy).
  app.dock?.hide()
  registerWindowControls()
  registerActivity()
  createWindow()
})
