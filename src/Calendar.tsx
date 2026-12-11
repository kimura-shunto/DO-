import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Heart, MapPin, UserRound, Users } from 'lucide-react'
import { DragPreview } from './DragPreview'
import { asDate, dateKey, plannedPeople, shortDate, type Person, type Schedule } from './model'

const statuses = [
  ['practice-ended', '練習終了'],
  ['practice-open', '練習予定'], ['event-open', 'イベント'], ['memo-day', 'メモ']
] as const

export function Calendar({ month, selected, today, now, events, admin, copies, onMonth, onSelect, onToday, onDrop, onDoubleSelect, onStar, onStarBlocked }: {
  month: Date; selected: string; today: string; now: string; events: Schedule[]; admin: boolean; copies?: string[]
  onMonth: (amount: number) => void; onSelect: (date: string) => void; onToday?: () => void; onDrop?: (id: string, date: string) => void; onDoubleSelect?: (date: string) => void; onStar?: (event: Schedule) => void; onStarBlocked?: (reason: 'past' | 'multiple') => void
}) {
  const start = new Date(month.getFullYear(), month.getMonth(), 1)
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const hold = useRef<number | undefined>(undefined)
  const [drag, setDrag] = useState<{ id: string; title: string; x: number; y: number; target?: string }>()
  const [monthMotion, setMonthMotion] = useState<'next' | 'prev' | ''>('')
  const dragEdge = useRef<{ direction: number; at: number } | null>(null)
  useEffect(() => () => window.clearTimeout(hold.current), [])
  function changeMonth(amount: number) {
    setMonthMotion(amount > 0 ? 'next' : 'prev')
    dragEdge.current = { direction: amount, at: Date.now() }
    onMonth(amount)
    window.setTimeout(() => setMonthMotion(''), 460)
  }
  const dateUnder = (x: number, y: number) => document.elementFromPoint(x, y)?.closest<HTMLButtonElement>('button[data-date]')?.dataset.date
  const ignoreClick = useRef(false)
  const lastTouch = useRef<{ date: string; at: number } | undefined>(undefined)
  const days = Array.from({ length: Math.ceil((start.getDay() + last.getDate()) / 7) * 7 }, (_, index) =>
    new Date(start.getFullYear(), start.getMonth(), index + 1 - start.getDay()))
  return <section className="card calendar" aria-label="月間カレンダー">
    <div className="calendar-head">
      <h2>{month.getFullYear()}年 <strong>{month.getMonth() + 1}</strong>月</h2>
      <div className="row controls">
        {onToday && <button className="secondary calendar-today" onClick={onToday}>今日</button>}
        <button className="icon-button" aria-label="前の月" onClick={() => changeMonth(-1)}><ChevronLeft size={19}/></button>
        <button className="icon-button" aria-label="次の月" onClick={() => changeMonth(1)}><ChevronRight size={19}/></button>
      </div>
    </div>
    <div className={'calendar-grid ' + (monthMotion ? 'calendar-slide-' + monthMotion : '')} onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return
      // 星の操作は日付セルの長押しコピー・スワイプ処理から切り離す。
      // ここで親ボタンが pointer capture すると、星のクリックが親へ吸われてしまう。
      if ((event.target as HTMLElement).closest('.day-star')) return
      window.clearTimeout(hold.current)
      ignoreClick.current = false
      const element = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-date]')
      pointer.current = { x: event.clientX, y: event.clientY }
      const source = events.find(item => item.id === element?.dataset.event)
      if (admin && onDrop && source) {
        const { clientX: x, clientY: y } = event
        hold.current = window.setTimeout(() => {
          hold.current = undefined
          setDrag({ id: source.id, title: source.kind === 'memo' ? source.note : source.title, x, y, target: source.date })
        }, 350)
      }
      if (event.pointerType === 'mouse') (element ?? event.currentTarget).setPointerCapture(event.pointerId)
    }} onPointerMove={event => {
      const origin = pointer.current
      if (!event.isPrimary || !origin) return
      if (hold.current !== undefined && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 14) {
        window.clearTimeout(hold.current)
        hold.current = undefined
      }
      const { clientX: x, clientY: y } = event
      const target = dateUnder(x, y)
      // While holding a schedule, hovering the left/right edge moves to the
      // adjacent month. The pointer can then be released on the new month's
      // date cell to complete the copy.
      if (drag && onDrop) {
        const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
        const edge = Math.min(54, rect.width * .1)
        const direction = x <= rect.left + edge ? -1 : x >= rect.right - edge ? 1 : 0
        const now = Date.now()
        if (!direction) dragEdge.current = null
        else if (!dragEdge.current || dragEdge.current.direction !== direction || now - dragEdge.current.at > 700) {
          changeMonth(direction)
        }
      }
      setDrag(previous => previous ? { ...previous, x, y, target } : previous)
    }} onPointerCancel={() => {
      pointer.current = null
      dragEdge.current = null
      window.clearTimeout(hold.current)
      hold.current = undefined
      setDrag(undefined)
    }} onPointerUp={event => {
      if (!event.isPrimary) return
      window.clearTimeout(hold.current)
      hold.current = undefined
      setDrag(undefined)
      const origin = pointer.current
      pointer.current = null
      if (!origin) return
      const date = dateUnder(event.clientX, event.clientY)
      const dx = event.clientX - origin.x
      const dy = event.clientY - origin.y
      const distance = Math.hypot(dx, dy)
      if (drag && distance > 14) {
        ignoreClick.current = true
        if (date) onDrop?.(drag.id, date)
      } else if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy)) {
        ignoreClick.current = true
        changeMonth(dx < 0 ? 1 : -1)
      } else if (event.pointerType === 'touch' && distance < 14 && date && onDoubleSelect) {
        const now = Date.now()
        if (lastTouch.current?.date === date && now - lastTouch.current.at < 330) {
          ignoreClick.current = true
          lastTouch.current = undefined
          onDoubleSelect(date)
        } else lastTouch.current = { date, at: now }
      }
    }} onContextMenu={event => { if (admin) event.preventDefault() }}>
      {'日月火水木金土'.split('').map(day => <span key={day} className="weekday">{day}</span>)}
      {days.map(day => {
        const key = dateKey(day)
        const entries = events.filter(event => event.date === key)
        const eventEntry = entries.find(event => event.kind === 'event')
        const practiceEntry = entries.find(event => event.kind === 'practice')
        const entry = eventEntry ?? practiceEntry ?? entries[0]
        const active = copies ? copies.includes(key) : key === selected
        const ended = entry && entry.date + entry.end < today + now
        const status = eventEntry ? (entries.some(item => item.kind !== 'memo' && item.going) ? 'event-going' : 'event-open')
          : entry?.kind === 'memo' ? 'memo-day' : entry ? (ended ? 'practice-ended' : (entry.going ? 'practice-going' : 'practice-open')) : ''
        const label = statuses.find(([id]) => id === status)?.[1]
        const actionable = entries.filter(item => item.kind !== 'memo')
        const singleAction = entries.length === 1 && actionable.length === 1 ? actionable[0] : undefined
        // 未来は参加予定(going)、終了後は実際の出席(attended)を星の状態に使う。
        // 複数予定日は、1件でも参加予定・出席があれば★にする。
        const starred = actionable.some(item => {
          const past = item.date + item.end < today + now
          return past ? item.attended : item.going
        })
        const starVisible = actionable.length > 0
        const starLocked = entries.length > 1 || Boolean(singleAction && singleAction.date + singleAction.end < today + now)
        return <button key={key} data-date={key} data-event={entry?.id} aria-label={shortDate(key) + (label ? ' ' + label : '') + (entry ? ' ' + entry.title + (entry.kind === 'practice' ? ' ' + (entry.count + Number(entry.going)) + '人' : '') : '') + (entries.length > 1 ? ' 他' + (entries.length - 1) + '件' : '')} aria-pressed={active}
          className={'day ' + (day.getMonth() !== month.getMonth() ? 'outside ' : '') + (active ? 'selected ' : '') + (key === today ? 'current ' : '') + (admin && entry && onDrop ? 'can-copy ' : '') + status + (drag?.target === key ? ' date-drop-target' : '')}
          onKeyDown={onDoubleSelect ? event => { if (event.shiftKey && event.key === 'Enter') { event.preventDefault(); onDoubleSelect(key) } } : undefined}
          onDoubleClick={onDoubleSelect ? () => { if (!ignoreClick.current) onDoubleSelect(key) } : undefined}
          onClick={event => { if (event.detail === 0 || !ignoreClick.current) onSelect(key); ignoreClick.current = false }}>
          <span className="day-number">{day.getDate()}</span>
          {/* Titles/notes stay in the detail panel so long text never changes
              the height of a calendar cell. */}
          {entry?.kind === 'practice' && <span className="day-count"><UserRound size={12} aria-hidden="true"/>{entry.count + Number(entry.going)}</span>}
          {starVisible && <span className={'day-star ' + (starred ? 'active ' : '') + (starLocked ? 'past' : '')} role="img" aria-label={starred ? '参加登録済み' : '参加未登録'} onPointerDown={event => event.stopPropagation()} onClick={event => {
            event.stopPropagation()
            // 複数予定日と終了済み予定は、星から変更せず詳細画面でのみ操作する。
            if (starLocked) {
              const allPast = actionable.length > 0 && actionable.every(item => item.date + item.end < today + now)
              onStarBlocked?.(allPast ? 'past' : 'multiple')
            } else if (singleAction) onStar?.(singleAction)
          }}><Heart size={15} fill={starred ? 'currentColor' : 'none'}/></span>}
          {entries.length > 1 && <span className="day-overlap">{entries.length}件</span>}
        </button>
      })}
    </div>
    {drag && <DragPreview x={drag.x} y={drag.y}><CalendarDays size={16}/><span>{drag.title}</span></DragPreview>}
    {!copies && <div className="legend">{statuses.map(([id, label]) => <span key={id}><i className={id}/>{label}</span>)}</div>}
  </section>
}

export function ScheduleCard({ date, entries, self, signedIn, onOpen, onRsvp }: { date: string; entries: Schedule[]; self: Omit<Person, 'team'>; signedIn: boolean; onOpen: (event: Schedule) => void; onRsvp: (event: Schedule) => void }) {
  const day = asDate(date)
  return <section className="card agenda">
    <div className="section-kicker"><CalendarDays size={15}/> SELECTED DAY</div>
    <h2>{day.getMonth() + 1}月{day.getDate()}日 <small>{['日','月','火','水','木','金','土'][day.getDay()]}曜日</small></h2>
    {entries.length ? [...entries].sort((a,b) => Number(b.kind === 'event') - Number(a.kind === 'event') || a.start.localeCompare(b.start)).map(event => {
      if (event.kind === 'memo') return <article className="agenda-event" key={event.id}>
        <span className="kind memo-kind">メモ</span><p className="preline agenda-memo">{event.note}</p>
        <button className="secondary" onClick={() => onOpen(event)}>メモを開く</button>
      </article>
      const people = plannedPeople(event, self)
      const men = people.filter(person => person.gender === '男' || person.gender === '男子').length
      return <article className="agenda-event" key={event.id}>
      <span className={'kind ' + (event.kind === 'event' ? 'special' : 'practice')}>{event.kind === 'event' ? 'イベント' : '練習'}</span>
      {event.kind === 'event' && <h3>{event.title}</h3>}
      <div className="event-meta"><span><Clock3/>{event.start} – {event.end}</span><span><MapPin/>{event.place}</span><span><Users/>{people.length}人（男：{men}　女：{people.length - men}）</span></div>
      <div className="agenda-actions"><button className={signedIn && event.going ? 'secondary' : 'primary'} onClick={() => onRsvp(event)}>{!signedIn ? 'ログインして参加する' : event.going ? '参加予定を取り消す' : '参加する'}</button><button className="secondary" onClick={() => onOpen(event)}>予定の詳細</button></div>
    </article> }) : <p className="empty">この日の予定はありません。</p>}
  </section>
}
