/** When a gentle reminder is due. Counts time spent at the computer, so a break away from it counts as one. */

export const REMINDERS = ['water', 'stretch', 'bed'] as const
export type Reminder = (typeof REMINDERS)[number]

const MINUTE_MS = 60_000
/** Time at the computer before each of these. */
const EVERY_MS = { water: 60 * MINUTE_MS, stretch: 45 * MINUTE_MS }
/** No input for this long and the time stops counting... */
const AWAY_MS = 2 * MINUTE_MS
/** ...and for this long, you've most likely been up already, so the stretch starts again. */
const BEEN_UP_MS = 5 * MINUTE_MS
/** Bedtime is from 11 pm until 5 am. */
const BED_FROM_HOUR = 23
const BED_UNTIL_HOUR = 5
/** One reminder at a time, with at least this long between two. */
const APART_MS = 2 * MINUTE_MS

export interface ReminderClock {
  /** Time at the computer since the last one. */
  water: number
  stretch: number
  /** The night it last mentioned bed, since once a night is plenty. */
  bedNight: string | null
  /** When it last reminded you of anything (ms since 1970). */
  saidAt: number
}

export const newReminderClock = (): ReminderClock => ({ water: 0, stretch: 0, bedNight: null, saidAt: 0 })

/** The night a time belongs to: 1 am on Saturday is still Friday night. */
const nightOf = (now: Date) => new Date(now.getTime() - BED_UNTIL_HOUR * 60 * MINUTE_MS).toDateString()

/**
 * Moves the clock on by `elapsed`, and gives back a reminder that's due, if there is one. It stays due until
 * `reminded` is called, so it can wait for a good moment.
 */
export function dueReminder(
  clock: ReminderClock,
  on: Record<Reminder, boolean>,
  { now, elapsed, away }: { now: Date; elapsed: number; away: number },
): Reminder | null {
  for (const kind of ['stretch', 'water'] as const) {
    if (!on[kind]) clock[kind] = 0
    else if (away < AWAY_MS) clock[kind] += elapsed
  }
  if (away >= BEEN_UP_MS) clock.stretch = 0

  if (away >= AWAY_MS || now.getTime() - clock.saidAt < APART_MS) return null
  const late = now.getHours() >= BED_FROM_HOUR || now.getHours() < BED_UNTIL_HOUR
  if (on.bed && late && clock.bedNight !== nightOf(now)) return 'bed'
  return (['stretch', 'water'] as const).find((kind) => on[kind] && clock[kind] >= EVERY_MS[kind]) ?? null
}

/** It has just said it. */
export function reminded(clock: ReminderClock, kind: Reminder, now: Date) {
  clock.saidAt = now.getTime()
  if (kind === 'bed') clock.bedNight = nightOf(now)
  else clock[kind] = 0
}
