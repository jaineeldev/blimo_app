import { useEffect, useReducer, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { isWorking, msLeft, type FocusSession } from '../focus'
import { dueReminder, newReminderClock, reminded } from '../reminders'
import { timerLine } from '../components/Chatter/lines'
import { useBuddyStore } from '../stores/buddyStore'

/** Checks the time at least this often, so a timer that ran out while the computer slept ends as it wakes. */
const CHECK_MS = 1_000
/** Found out this long after the time ran out, it's old news. */
const MISSED_MS = 5 * 60_000
/** How often it looks for a reminder that's due. */
const REMIND_CHECK_MS = 15_000
/** Just past the second, so the clock has properly ticked over. */
const TICK_SLACK_MS = 5

/** Ends the focus timer on time, gives the reminders you've switched on, and keeps the tray menu in step. */
export function useFocusTimer() {
  const { session, focusMinutes } = useBuddyStore(useShallow((s) => ({ session: s.session, focusMinutes: s.focusMinutes })))

  useEffect(() => {
    if (!session || session.endsAt === null) return
    const { endsAt } = session
    let timer = 0
    const check = () => {
      const left = endsAt - Date.now()
      if (left > 0) timer = window.setTimeout(check, Math.min(left, CHECK_MS))
      else useBuddyStore.getState().finishTimer(left < -MISSED_MS)
    }
    check()
    // While the window is hidden its own timers can run up to a minute late, so the main process keeps time too.
    const off = window.buddy?.onTimerCheck(() => {
      window.clearTimeout(timer)
      check()
    })
    return () => {
      window.clearTimeout(timer)
      off?.()
    }
  }, [session])

  useEffect(() => {
    window.buddy?.setTimer({ minutes: focusMinutes, session: session && { phase: session.phase, endsAt: session.endsAt } })
  }, [session, focusMinutes])

  useEffect(
    () =>
      window.buddy?.onTimerCommand((command) => {
        const { startTimer, pauseTimer, resumeTimer, stopTimer, panelOpen, quiet, say, focusMinutes } = useBuddyStore.getState()
        if (command === 'pause') pauseTimer()
        else if (command === 'resume') resumeTimer()
        else if (command === 'stop') stopTimer()
        else {
          startTimer('focus')
          // One line to say it's started, then it keeps quiet. (In the panel you can see that it has.)
          if (!panelOpen && !quiet) say(timerLine('started', focusMinutes))
        }
      }),
    [],
  )

  const reminders = useRef(newReminderClock())
  useEffect(() => {
    let last = Date.now()
    const look = async () => {
      const now = new Date()
      // The computer being asleep doesn't count as time at it.
      const elapsed = Math.min(now.getTime() - last, REMIND_CHECK_MS * 2)
      last = now.getTime()
      const { remindWater, remindStretch, remindBed } = useBuddyStore.getState()
      const on = { water: remindWater, stretch: remindStretch, bed: remindBed }
      const away = ((await window.buddy?.getIdleSeconds()) ?? 0) * 1_000
      const kind = dueReminder(reminders.current, on, { now, elapsed, away })
      if (!kind || !canRemind()) return
      reminded(reminders.current, kind, now)
      useBuddyStore.getState().remind(kind)
    }
    const timer = window.setInterval(() => void look(), REMIND_CHECK_MS)
    return () => window.clearInterval(timer)
  }, [])
}

/** A reminder waits until you're not focusing, you can see the buddy, and nothing else is being said. */
function canRemind(): boolean {
  const s = useBuddyStore.getState()
  const focusing = isWorking(s.session)
  const talking = s.chatter || s.updateBusy || s.timeUp || s.reminder || s.whatsNew || s.panelOpen
  return s.onboarded && !focusing && !talking && !s.aside && !document.hidden
}

/** The time left on a timer (ms), drawn again each time a second goes by. */
export function useTimeLeft(session: FocusSession | null): number {
  const [, tick] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (!session || session.endsAt === null) return
    let timer = 0
    const next = () => {
      timer = window.setTimeout(
        () => {
          tick()
          if (msLeft(session) > 0) next()
        },
        (msLeft(session) % 1_000) + TICK_SLACK_MS,
      )
    }
    next()
    return () => window.clearTimeout(timer)
  }, [session])
  return session ? msLeft(session) : 0
}
