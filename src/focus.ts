/** The focus timer's sums, kept apart from the screen: a stretch of focus, then a break. */

export type FocusPhase = 'focus' | 'break'

/** A stretch of focus that's under way, or the break after one. */
export interface FocusSession {
  phase: FocusPhase
  /** How long it was set for. */
  minutes: number
  /** When it ends (ms since 1970), so it stays right even if the computer sleeps. Null while paused. */
  endsAt: number | null
  /** What's left (ms) while it's paused. */
  leftMs: number
}

/** The lengths the panel offers. */
export const FOCUS_MINUTES = [15, 25, 45, 60] as const
export const BREAK_MINUTES = [5, 10, 15] as const

const MINUTE_MS = 60_000

export const startSession = (phase: FocusPhase, minutes: number, now = Date.now()): FocusSession => ({
  phase,
  minutes,
  endsAt: now + minutes * MINUTE_MS,
  leftMs: minutes * MINUTE_MS,
})

export const msLeft = (session: FocusSession, now = Date.now()) =>
  session.endsAt === null ? session.leftMs : Math.max(0, session.endsAt - now)

export const pauseSession = (session: FocusSession, now = Date.now()): FocusSession => ({
  ...session,
  leftMs: msLeft(session, now),
  endsAt: null,
})

export const resumeSession = (session: FocusSession, now = Date.now()): FocusSession =>
  session.endsAt === null ? { ...session, endsAt: now + session.leftMs } : session

/** Focusing right now, so it's behind its laptop and keeps quiet. Not on a break, and not while paused. */
export const isWorking = (session: FocusSession | null) => session?.phase === 'focus' && session.endsAt !== null

/** Time left as a clock: "17:42". Rounded up, so it starts on the full time and only reads 0:00 at the end. */
export function clock(ms: number): string {
  const seconds = Math.ceil(ms / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

/** Time left in a few words, for the panel's home list: "17 min left". */
export function roughly(ms: number): string {
  const minutes = Math.floor(ms / MINUTE_MS)
  return minutes < 1 ? 'Under a minute' : `${minutes} min left`
}
