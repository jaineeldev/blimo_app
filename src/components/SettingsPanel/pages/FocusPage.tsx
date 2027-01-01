import { useShallow } from 'zustand/react/shallow'
import { BREAK_MINUTES, FOCUS_MINUTES, clock, roughly, type FocusSession } from '../../../focus'
import { useTimeLeft } from '../../../hooks/useFocusTimer'
import { useBuddyStore } from '../../../stores/buddyStore'
import { Chip, NavRow, Section, TimerIcon, Toggle } from '../controls'

/** The focus timer, with the gentle reminders under it. */
export function FocusPage() {
  const session = useBuddyStore((s) => s.session)
  return (
    <div className="panel-body">
      {session ? <Running session={session} /> : <Ready />}
      <Reminders waiting={session?.phase === 'focus'} />
    </div>
  )
}

function Ready() {
  const { name, focusMinutes, breakMinutes } = useBuddyStore(
    useShallow((s) => ({ name: s.name, focusMinutes: s.focusMinutes, breakMinutes: s.breakMinutes })),
  )
  const { update, startTimer } = useBuddyStore.getState()
  return (
    <>
      <Section title="Focus for">
        <div className="chips chips--even" role="group" aria-label="Focus for">
          {FOCUS_MINUTES.map((m) => (
            <Chip key={m} selected={m === focusMinutes} onClick={() => update({ focusMinutes: m })}>
              {m} min
            </Chip>
          ))}
        </div>
      </Section>
      <Section title="Then a break of">
        <div className="chips chips--even" role="group" aria-label="Then a break of">
          {BREAK_MINUTES.map((m) => (
            <Chip key={m} selected={m === breakMinutes} onClick={() => update({ breakMinutes: m })}>
              {m} min
            </Chip>
          ))}
        </div>
        <button className="btn btn--solid btn--wide timer-start" onClick={() => startTimer('focus')}>
          Start focusing
        </button>
        <p className="page-note">{name.trim() || 'Your buddy'} stays quiet until you’re done.</p>
      </Section>
    </>
  )
}

function Running({ session }: { session: FocusSession }) {
  const breakMinutes = useBuddyStore((s) => s.breakMinutes)
  const { startTimer, pauseTimer, resumeTimer, stopTimer } = useBuddyStore.getState()
  const left = useTimeLeft(session)
  const focusing = session.phase === 'focus'
  // "3:40 pm", written the way the rest of the panel does.
  const until = session.endsAt && new Date(session.endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).toLowerCase()
  const words = focusing ? `Until ${until}, then a ${breakMinutes} minute break` : `On a break until ${until}`
  return (
    <div className="timer">
      <p className="timer-clock" role="timer">
        {clock(left)}
      </p>
      <p className="timer-until">{until ? words : 'Paused'}</p>
      <div className="timer-bar" aria-hidden="true">
        <i style={{ width: `${100 - (100 * left) / (session.minutes * 60_000)}%` }} />
      </div>
      <div className="timer-actions">
        {focusing ? (
          <button className="btn" onClick={session.endsAt === null ? resumeTimer : pauseTimer}>
            {session.endsAt === null ? 'Carry on' : 'Pause'}
          </button>
        ) : (
          <button className="btn" onClick={() => startTimer('focus')}>
            Back to it
          </button>
        )}
        <button className="btn" onClick={stopTimer}>
          {focusing ? 'Stop' : 'End break'}
        </button>
      </div>
    </div>
  )
}

function Reminders({ waiting }: { waiting: boolean }) {
  const { remindWater, remindStretch, remindBed } = useBuddyStore(
    useShallow((s) => ({ remindWater: s.remindWater, remindStretch: s.remindStretch, remindBed: s.remindBed })),
  )
  const { update } = useBuddyStore.getState()
  return (
    <Section title="Reminders">
      <div className="toggles">
        <Toggle label="Drink some water" hint="Every hour" checked={remindWater} onChange={(v) => update({ remindWater: v })} />
        <Toggle label="Have a stretch" hint="Every 45 minutes" checked={remindStretch} onChange={(v) => update({ remindStretch: v })} />
        <Toggle label="Time for bed" hint="After 11 pm" checked={remindBed} onChange={(v) => update({ remindBed: v })} />
      </div>
      {waiting && <p className="page-note">These wait until your break.</p>}
    </Section>
  )
}

/** Its row on the home page. By itself, so only this is drawn again each second. */
export function FocusRow({ onClick }: { onClick: () => void }) {
  const { session, focusMinutes } = useBuddyStore(useShallow((s) => ({ session: s.session, focusMinutes: s.focusMinutes })))
  const left = useTimeLeft(session)
  let value = <>{focusMinutes} min</>
  if (session) {
    const words = session.endsAt === null ? 'Paused' : session.phase === 'break' ? `Break, ${clock(left)}` : roughly(left)
    value = <span className="nav-value--strong">{words}</span>
  }
  return <NavRow page="focus" icon={<TimerIcon />} label="Focus and breaks" value={value} onClick={onClick} />
}
