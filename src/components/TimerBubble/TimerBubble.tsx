import { useEffect, useState, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { reminderLine, timerLine } from '../Chatter/lines'
import { SpeechBubble, TYPE_MS } from '../SpeechBubble/SpeechBubble'
import { useBubblePlacement } from '../SpeechBubble/useBubblePlacement'
import { useBuddyStore } from '../../stores/buddyStore'

/** A reminder steps aside by itself after this long. Time's up waits for you. */
const REMINDER_LINGER_MS = 20_000
/** Pleased with you for a good while, so you catch it when you look up. */
const PROUD_OF_YOU_MS = 8_000
/** Finishes leaving even if the fade never completes, for example while the window isn't drawing. */
const LEAVE_FALLBACK_MS = 600

/** What the buddy says when the focus timer runs out, and the reminders you've switched on. */
export function TimerBubble() {
  const { timeUp, reminder, onboarded } = useBuddyStore(
    useShallow((s) => ({ timeUp: s.timeUp, reminder: s.reminder, onboarded: s.onboarded })),
  )
  // The intro has the floor until it's finished.
  if (!onboarded) return null
  if (timeUp) return <TimeUp key={timeUp.id} {...timeUp} />
  if (reminder) return <ReminderBubble key={reminder.id} kind={reminder.kind} />
  return null
}

function TimeUp({ phase, minutes }: { phase: 'focus' | 'break'; minutes: number }) {
  const breakMinutes = useBuddyStore((s) => s.breakMinutes)
  const { startTimer, clearTimeUp } = useBuddyStore.getState()
  // Chosen once, so the line doesn't change under you while the bubble is up.
  const [text] = useState(() => timerLine(phase, minutes))

  useEffect(() => {
    const { react, bump, aside } = useBuddyStore.getState()
    react(phase === 'focus' ? 'happy' : 'excited', phase === 'focus' ? PROUD_OF_YOU_MS : 1_600)
    bump()
    // Nobody can see it celebrate, so a quiet notification says so instead.
    if (document.hidden || aside) window.buddy?.notify(text)
  }, [phase, text])

  return (
    <Says text={text} onDone={clearTimeUp}>
      {(leave) =>
        phase === 'focus' ? (
          <>
            <button type="button" className="bubble-btn" onClick={() => startTimer('break')}>
              Take {breakMinutes}
            </button>
            <button type="button" className="bubble-btn bubble-btn--ghost" onClick={() => startTimer('focus')}>
              Keep going
            </button>
            <button type="button" className="bubble-btn bubble-btn--ghost" onClick={leave}>
              I’m done
            </button>
          </>
        ) : (
          <>
            <button type="button" className="bubble-btn" onClick={() => startTimer('focus')}>
              Let’s go
            </button>
            <button type="button" className="bubble-btn bubble-btn--ghost" onClick={leave}>
              Not now
            </button>
          </>
        )
      }
    </Says>
  )
}

function ReminderBubble({ kind }: { kind: Parameters<typeof reminderLine>[0] }) {
  const [text] = useState(() => reminderLine(kind))
  useEffect(() => {
    const { react, bump } = useBuddyStore.getState()
    // Still looking sleepy once it has finished asking.
    if (kind === 'bed') react('sleepy', 6_000)
    else react('curious', 1_800)
    bump()
  }, [kind])
  return (
    <Says text={text} lingerMs={REMINDER_LINGER_MS} onDone={useBuddyStore.getState().clearReminder}>
      {(leave) => (
        <button type="button" className="bubble-btn bubble-btn--ghost" onClick={leave}>
          Okay
        </button>
      )}
    </Says>
  )
}

/** A bubble with buttons, which are given a way to send it off. Without `lingerMs` it stays until then. */
function Says({
  text,
  lingerMs,
  onDone,
  children,
}: {
  text: string
  lingerMs?: number
  onDone: () => void
  children: (leave: () => void) => ReactNode
}) {
  const size = useBuddyStore((s) => s.size)
  // Follows the buddy: it flips under it near the top of the screen, even if carried there mid-sentence.
  const placement = useBubblePlacement(size)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (lingerMs === undefined) return
    const timer = window.setTimeout(() => setLeaving(true), text.length * TYPE_MS + lingerMs)
    return () => window.clearTimeout(timer)
  }, [text, lingerMs])

  useEffect(() => {
    if (!leaving) return
    const timer = window.setTimeout(onDone, LEAVE_FALLBACK_MS)
    return () => window.clearTimeout(timer)
  }, [leaving, onDone])

  return (
    <div ref={placement.ref} className="bubble-anchor" style={placement.style}>
      <SpeechBubble text={text} tail={placement.tail} within={placement.within} leaving={leaving} onLeft={onDone}>
        <div className="bubble-actions">{children(() => setLeaving(true))}</div>
      </SpeechBubble>
    </div>
  )
}
