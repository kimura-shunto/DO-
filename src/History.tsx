import { useLayoutEffect, useRef, useState } from 'react'
import { Activity, CalendarDays, Layers, Target } from 'lucide-react'
import { asDate, demoPeople, type Schedule, type Session } from './model'
import { useSwipe } from './swipe'

type Bucket = { year: number; month: number; total: number; attended: number; comparison: number; sampleAttended: number }
const samples = [62, 57, 68, 73, 71, 66, 74, 60, 57, 69, 78, 76, 61, 66, 73, 69, 58, 80, 75, 71, 81]
const averages = [67, 61, 65, 73, 66, 67, 65, 71, 63, 69, 72, 65, 70, 68, 71, 70, 64, 71, 67, 72, 71]
const percentage = (attended: number, total: number) => total ? Math.round(attended / total * 100) : 0
function attendanceRanks(events: Schedule[], sessions: Record<string, Session>, selfName: string, today: string, demo: boolean, monthly: number, cumulative: number) {
  const counts = new Map<string, { monthly: number; cumulative: number }>()
  if (demo) {
    const sampleCounts = [[6, 125], [4, 117], [4, 115], [3, 108], [2, 94]]
    sampleCounts.forEach(([monthly, cumulative], index) => counts.set(demoPeople[index].name, { monthly, cumulative }))
  }
  for (const event of events) {
    if (event.kind !== 'practice' || event.date > today) continue
    const session = sessions[event.id]
    if (!session) continue
    const names = new Set([...(session.attendees ?? []), ...session.people.map(person => person.name)])
    for (const name of names) {
      if (name === selfName) continue
      const count = counts.get(name) ?? { monthly: 0, cumulative: 0 }
      count.cumulative++
      if (event.date.slice(0, 7) === today.slice(0, 7)) count.monthly++
      counts.set(name, count)
    }
  }
  counts.delete(selfName)
  const peers = [...counts.values()]
  return {
    monthly: monthly ? 1 + peers.filter(peer => peer.monthly > monthly).length : undefined,
    cumulative: cumulative ? 1 + peers.filter(peer => peer.cumulative > cumulative).length : undefined
  }
}

function Rank({ value }: { value?: number }) {
  return value && value <= 5 ? <span className="rank-badge">{value}位</span> : null
}

export function History({ events, sessions, selfName, today, now, demo }: { events: Schedule[]; sessions: Record<string, Session>; selfName: string; today: string; now: string; demo: boolean }) {
  const [long, setLong] = useState(false)
  const swipe = useSwipe(direction => setLong(direction > 0))
  const chartScroll = useRef<HTMLDivElement>(null)
  const current = asDate(today)
  function month(offset: number): Bucket {
    const date = new Date(current.getFullYear(), current.getMonth() + offset, 1)
    const year = date.getFullYear()
    const month = date.getMonth()
    const prefix = year + '-' + String(month + 1).padStart(2, '0')
    const practice = events.filter(event => event.kind === 'practice' && event.date.startsWith(prefix) && (event.attended || event.date + event.end < today + now))
    const sampleTotal = demo && offset < 0 && !practice.length ? 8 : 0
    const sampleValue = samples.at(offset - 1) ?? 0
    const sampleAttended = Math.round(sampleTotal * sampleValue / 100)
    return { year, month, sampleAttended, total: practice.length || sampleTotal, attended: practice.length ? practice.filter(event => event.attended).length : sampleAttended, comparison: demo ? averages.at(offset - 1) ?? 0 : 0 }
  }
  const latest = month(0)
  const earlier = month(-1)
  const difference = percentage(latest.attended, latest.total) - percentage(earlier.attended, earlier.total)
  const annual = Array.from({ length: current.getMonth() + 1 }, (_, index) => month(-index)).reduce((totals, bucket) => ({ attended: totals.attended + bucket.attended, total: totals.total + bucket.total }), { attended: 0, total: 0 })
  const recorded = events.filter(event => event.kind === 'practice' && event.attended && event.date <= today).length
  const cumulative = recorded + (demo ? samples.reduce((total, _, index) => total + month(-index - 1).sampleAttended, 0) : 0)
  const ranks = attendanceRanks(events, sessions, selfName, today, demo, latest.attended, cumulative)
  const summary = long ? annual : latest
  const seasonOffset = (current.getMonth() + 1) % 3
  const periodOffsets = long
    ? Array.from({ length: 13 }, (_, index) => (index - 12) * 3 - seasonOffset)
    : Array.from({ length: 37 }, (_, index) => index - 24)
  const currentPeriodOffset = long ? -seasonOffset : 0
  useLayoutEffect(() => {
    const scroll = chartScroll.current
    if (!scroll) return
    const currentPeriod = scroll.querySelector<HTMLElement>('[data-current-period="true"]')
    if (!currentPeriod) return
    const target = currentPeriod.offsetLeft + currentPeriod.offsetWidth - scroll.clientWidth
    scroll.scrollLeft = Math.max(0, Math.min(scroll.scrollWidth - scroll.clientWidth, target))
  }, [long])
  const bars = periodOffsets.map((periodOffset) => {
    const dates = long ? Array.from({ length: 3 }, (_, i) => periodOffset + i).map(month) : [month(periodOffset)]
    const first = dates[0]
    const season = [11, 0, 1].includes(first.month) ? '冬' : first.month <= 4 ? '春' : first.month <= 7 ? '夏' : '秋'
    const label = long ? season : first.month + 1 + '月'
    const attended = dates.reduce((sum, date) => sum + date.attended, 0)
    const total = dates.reduce((sum, date) => sum + date.total, 0)
    return { label, year: first.year, mine: percentage(attended, total), average: Math.round(dates.reduce((sum, date) => sum + date.comparison, 0) / dates.length), current: periodOffset === currentPeriodOffset }
  })
  return <div className="swipe-panel" {...swipe}>
    <div className="tabs compact history-switch" aria-label="表示期間"><button aria-pressed={!long} onClick={() => setLong(false)}>SHORT</button><button aria-pressed={long} onClick={() => setLong(true)}>LONG</button></div>
    <div className="stats">
      <article className="card stat"><div className="stat-head"><CalendarDays size={19}/>{!long && <Rank value={ranks.monthly}/>}</div><p>{long ? '今年の参加' : '今月の参加'}</p><div className="stat-value"><strong>{summary.attended}回</strong></div></article>
      <article className="card stat"><div className="stat-head"><Target size={19}/>{!long && <span className="trend" aria-label={difference > 0 ? '先月より上昇' : difference < 0 ? '先月より低下' : '先月と同じ'}>{difference > 0 ? '↑ UP' : difference < 0 ? '↓ DOWN' : '–'}</span>}</div><p>{long ? '今年の参加率' : '今月の参加率'}</p><div className="stat-value"><strong>{percentage(summary.attended, summary.total)}%</strong></div></article>
      <article className="card stat"><div className="stat-head"><Layers size={19}/><Rank value={ranks.cumulative}/></div><p>累計参加</p><div className="stat-value"><strong>{cumulative}回</strong></div></article>
    </div>
    <section className="card chart">
      <div className="section-kicker"><Activity size={15}/> ATTENDANCE</div>
      <h2>{long ? '季節別の参加率' : '月別の参加率'}</h2>
      <div className="chart-scroll" ref={chartScroll} onTouchStart={event => event.stopPropagation()} onTouchMove={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}><div key={long ? 'long' : 'short'} className={'chart-slider ' + (long ? 'long' : 'short')}><div className="chart-legend"><span><i/>自分</span><span><i/>サークル平均</span></div>
      <div className="plot"><div className="axis">{[100,75,50,25,0].map(point => <span key={point}>{point}%</span>)}</div><div className="bars">{bars.map(({label, year, mine, average, current: currentPeriod}) => <div className="bar-group" data-current-period={currentPeriod || undefined} key={year + label + String(mine)} aria-label={year + '年' + label + ' 自分 ' + mine + '%、サークル平均 ' + average + '%'}><div className="bar-pair"><span title={'自分 ' + mine + '%'} style={{ height: mine + '%' }}/><span title={'サークル平均 ' + average + '%'} style={{ height: average + '%' }}/></div><small>{long ? <>{year}<br/>{label}</> : label}</small></div>)}</div></div></div></div>
      {long && <p className="muted">春 3〜5月、夏 6〜8月、秋 9〜11月、冬 12〜2月</p>}
      {demo && <p className="muted">サークル平均・順位・過去の一部にはサンプル記録を含みます。</p>}
    </section>
  </div>
}
