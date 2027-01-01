import { Notification, ipcMain, type BrowserWindow } from 'electron'

/** setTimeout can't count past this; no timer comes close, so anything longer is a mistake. */
const LONGEST_MS = 24 * 60 * 60_000
const NOTICE_MAX_LENGTH = 200

export interface FocusTimer {
  readonly state: TimerState
  /** Passes on something picked in the tray menu. The timer itself lives in the renderer. */
  send(command: TimerCommand): void
  onChange(listener: () => void): void
}

/**
 * The main process's side of the focus timer: what it's up to, for the tray menu; a prompt the moment it
 * runs out, since a hidden window's own timers can be up to a minute late; and a notification when the
 * buddy is out of sight and couldn't tell you itself.
 */
export function startFocusTimer(win: BrowserWindow): FocusTimer {
  const listeners: (() => void)[] = []
  let state: TimerState = { minutes: 25, session: null }
  let alarm: ReturnType<typeof setTimeout> | undefined
  // Held on to, or it could be cleaned up before it's clicked.
  let notice: Notification | null = null

  const send = (channel: string, ...args: unknown[]) => {
    if (!win.isDestroyed()) win.webContents.send(channel, ...args)
  }

  ipcMain.removeAllListeners('timer:state')
  ipcMain.on('timer:state', (_event, next: TimerState) => {
    state = next
    clearTimeout(alarm)
    const left = (next.session?.endsAt ?? NaN) - Date.now()
    if (left >= 0 && left < LONGEST_MS) alarm = setTimeout(() => send('buddy:timer-check'), left + 1)
    listeners.forEach((listener) => listener())
  })

  ipcMain.removeAllListeners('timer:notify')
  ipcMain.on('timer:notify', (_event, text: string) => {
    if (!Notification.isSupported()) return
    notice = new Notification({ title: 'Blimo', body: String(text).slice(0, NOTICE_MAX_LENGTH), silent: true })
    notice.on('click', () => {
      if (!win.isDestroyed()) win.show()
    })
    notice.show()
  })

  win.on('closed', () => clearTimeout(alarm))

  return {
    get state() {
      return state
    },
    send: (command) => send('buddy:timer-command', command),
    onChange: (listener) => void listeners.push(listener),
  }
}
