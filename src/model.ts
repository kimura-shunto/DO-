export type Schedule = {
  id: string
  date: string
  title: string
  start: string
  end: string
  place: string
  note: string
  kind: 'practice' | 'event' | 'memo'
  count: number
  going: boolean
  attended: boolean
}
export type Gender = '男' | '女' | '男子' | '女子'
export type Person = { id: string; name: string; gender: Gender; team: number; sittingOut?: boolean }
export type NewsItem = { id: string; title: string; body: string; date: string; kind: 'practice' | 'gear' | 'manual'; targetDates?: string[] }
export type Match = { a: string; b: string; done?: boolean }
export type Session = { people: Person[]; attendees?: string[]; mode: '男' | '女' | '男女混合' | '男女別' | '男子' | '女子'; teams: number; maleTeams?: number; femaleTeams?: number; courts?: number; draft: Match[]; published: Match[] }
export const japanDate = (date: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
export const japanTime = (date: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' }).format(date)
export const demoDate = japanDate(new Date())
export function shiftDay(date: string, days: number) {
  const value = asDate(date)
  value.setDate(value.getDate() + days)
  return dateKey(value)
}
export const dateKey = (date: Date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
export const asDate = (date: string) => new Date(date + 'T00:00:00')
export const shortDate = (date: string) => new Intl.DateTimeFormat('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' }).format(asDate(date))
export function uid() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}
export const newSchedule = (date: string): Schedule => ({ id: '', date, title: '通常練習', start: '18:00', end: '21:00', place: '', note: '', kind: 'practice', count: 0, going: false, attended: false })
export const demoPeople: Omit<Person, 'team'>[] = [
  '佐々木 蓮','山田 琉生','林 翔太','田中 湊','渡辺 悠真','斉藤 海','藤田 樹','松本 颯',
  '加藤 陸','鈴木 蒼','石川 奏','阿部 律','近藤 新','清水 柊','井上 葵','小林 陽菜',
  '中村 澪','伊藤 遥','森 結衣','山口 紬','高橋 咲','原 凛','三浦 楓','岡田 結',
  '池田 雫','木村 和','坂本 岳','中島 慧','前田 優','福田 唯','西村 翼','小川 空'
].map((name, index) => ({ id: 'p' + index, name, gender: index < 14 || (index >= 24 && index % 2 === 0) ? '男' : '女' }))
export const schedules: Schedule[] = [
  { offset: -17, count: 25, attended: true }, { offset: -14, count: 32, attended: true },
  { offset: -10, count: 24, attended: false }, { offset: -7, count: 30, attended: true },
  { offset: -3, count: 27, attended: true }, { offset: 0, count: 18, attended: false },
  { offset: 4, count: 28, attended: false }, { offset: 7, count: 31, attended: false }
].map(({ offset, count, attended }) => ({
  ...newSchedule(shiftDay(demoDate, offset)), id: 'practice-' + offset, count, attended,
  going: offset === 4, place: '中央スポーツセンター', note: '体育館シューズと飲み物を持参してください。途中参加も歓迎です。'
}))
schedules.push({ ...newSchedule(shiftDay(demoDate, 7)), id: 'event', kind: 'event', title: 'サークル交流会', start: '17:00', end: '20:00', place: '駅前コミュニティホール', count: 22 })
export const initialNews: NewsItem[] = [
  { id: 'n1', title: '練習日程が追加されました', body: 'カレンダーから練習日程をご確認ください。', date: shiftDay(demoDate, -1), kind: 'practice' },
  { id: 'n3', title: 'サークル交流会について', body: '交流会を開催します。参加予定の登録をお願いします！', date: shiftDay(demoDate, -4), kind: 'manual' }
]
export function plannedPeople(event: Schedule, self: Omit<Person, 'team'>) {
  const people = demoPeople.slice(0, event.count)
  return event.going ? [...people, self] : people
}
export const emptySession: Session = { people: [], mode: '男女混合', teams: 2, draft: [], published: [] }
export const demoSession: Session = {
  ...emptySession,
  teams: 4,
  people: demoPeople.slice(0, 22).map((person, index) => ({ ...person, team: index % 4 + 1 })),
  draft: matches(4),
  published: matches(4)
}

export function matchesMode(mode: Session['mode'], gender: Person['gender']) {
  return mode === '男女混合' || mode === '男女別' || (mode === '男' || mode === '男子') && (gender === '男' || gender === '男子') || (mode === '女' || mode === '女子') && (gender === '女' || gender === '女子')
}

export function addPerson(session: Session, person: Omit<Person, 'team'>): Session {
  if (session.people.some(existing => existing.id === person.id)) return session
  const split = session.mode === '男女別' && (session.femaleTeams ?? 1) >= 2
  const female = person.gender === '女' || person.gender === '女子'
  const teamCount = split ? (female ? session.femaleTeams ?? 1 : session.maleTeams ?? 1) : session.teams
  const sizes = Array<number>(Math.max(1, teamCount)).fill(0)
  for (const existing of session.people) {
    const sameGroup = !split || (female ? existing.gender === '女' || existing.gender === '女子' : existing.gender === '男' || existing.gender === '男子')
    if (sameGroup && existing.team) sizes[existing.team - 1]++
  }
  const team = !person.sittingOut && matchesMode(session.mode, person.gender) ? sizes.indexOf(Math.min(...sizes)) + 1 : 0
  return { ...session, people: [...session.people, { ...person, team }] }
}
export function matches(teams: number): Match[] {
  const lineup = Array.from({ length: teams }, (_, index) => index + 1)
  if (lineup.length % 2) lineup.push(0)
  const rows: Match[] = []
  for (let round = 0; round < lineup.length - 1; round++) {
    const courts = lineup.slice(0, lineup.length / 2).flatMap((a, index) => {
      const b = lineup[lineup.length - index - 1]
      return a && b ? ['チーム ' + a + ' vs チーム ' + b] : []
    })
    for (let index = 0; index < courts.length; index += 2) rows.push({ a: courts[index], b: courts[index + 1] ?? '' })
    lineup.splice(1, 0, lineup.pop()!)
  }
  return rows
}

function roundRobinPairs(prefix: string, count: number) {
  const lineup = Array.from({ length: count }, (_, index) => index + 1)
  if (lineup.length % 2) lineup.push(0)
  const pairs: string[] = []
  for (let round = 0; round < lineup.length - 1; round++) {
    for (let index = 0; index < lineup.length / 2; index++) {
      const a = lineup[index]
      const b = lineup[lineup.length - index - 1]
      if (a && b) pairs.push(`${prefix}${a} vs ${prefix}${b}`)
    }
    lineup.splice(1, 0, lineup.pop()!)
  }
  return pairs
}

function pairTeams(pair: string) {
  return [...pair.matchAll(/(?:男子|女子|チーム)\s*(\d+)/g)].map(match => match[0])
}

// Reorder otherwise-valid pairings so a team does not play three times in a row,
// while giving teams that just rested priority for the next available game.
function balancePairs(pairs: string[]) {
  const remaining = [...pairs]
  const playedStreak = new Map<string, number>()
  const restStreak = new Map<string, number>()
  const allTeams = [...new Set(pairs.flatMap(pairTeams))]
  const ordered: string[] = []
  while (remaining.length) {
    const safe = remaining.filter(pair => pairTeams(pair).every(team => (playedStreak.get(team) ?? 0) < 2))
    const candidates = safe.length ? safe : remaining
    let best = 0
    let bestScore = Number.NEGATIVE_INFINITY
    candidates.forEach(pair => {
      const score = pairTeams(pair).reduce((sum, team) => sum + (restStreak.get(team) ?? 0) * 5 - (playedStreak.get(team) ?? 0) * 4, 0)
      const index = remaining.indexOf(pair)
      if (score > bestScore) { bestScore = score; best = index }
    })
    const selected = remaining.splice(best, 1)[0]
    const active = new Set(pairTeams(selected))
    allTeams.forEach(team => {
      if (active.has(team)) { playedStreak.set(team, (playedStreak.get(team) ?? 0) + 1); restStreak.set(team, 0) }
      else { playedStreak.set(team, 0); restStreak.set(team, (restStreak.get(team) ?? 0) + 1) }
    })
    ordered.push(selected)
  }
  return ordered
}

/** Generate a rotation that follows the club's gender-specific court rules. */
export function generateMatches(session: Session): Match[] {
  const courts = Math.max(1, session.courts ?? 2)
  const mode = session.mode
  if (mode !== '男女別') {
    const prefix = mode === '男' || mode === '男子' ? '男子 ' : mode === '女' || mode === '女子' ? '女子 ' : 'チーム '
    const pairs = balancePairs(roundRobinPairs(prefix, Math.max(2, session.teams)))
    const rows: Match[] = []
    for (let index = 0; index < pairs.length; index += courts) rows.push({ a: pairs[index] ?? '', b: pairs[index + 1] ?? '' })
    return rows
  }

  const male = Math.max(1, session.maleTeams ?? Math.floor(session.teams / 2))
  const female = Math.max(1, session.femaleTeams ?? session.teams - male)
  // With fewer than two women's teams there is no women's round-robin; combine everyone.
  if (female < 2) return generateMatches({ ...session, mode: '男女混合', teams: Math.max(2, male + female) })

  const men = balancePairs(roundRobinPairs('男子 ', male))
  const women = balancePairs(roundRobinPairs('女子 ', female))
  const femaleEvery = male > female * 2 ? 5 : 2
  const baseRows = Math.max(1, Math.ceil(men.length / courts))
  const femaleGoal = Math.max(women.length, Math.ceil(baseRows * (femaleEvery === 5 ? 2 / 5 : 1 / 2)))
  const plannedRows = Math.max(1, Math.ceil((men.length + femaleGoal) / courts))
  const rows: Match[] = []
  let maleIndex = 0
  let femaleIndex = 0
  let row = 0
  while (maleIndex < men.length || femaleIndex < femaleGoal) {
    const cells: string[] = []
    const femaleTurn = Math.floor((row + 1) * femaleGoal / plannedRows) > Math.floor(row * femaleGoal / plannedRows)
    if (femaleTurn && femaleIndex < femaleGoal) cells.push(women[femaleIndex++ % women.length])
    while (cells.length < courts && maleIndex < men.length) cells.push(men[maleIndex++])
    if (!cells.length && femaleIndex < femaleGoal) cells.push(women[femaleIndex++ % women.length])
    rows.push({ a: cells[0] ?? '', b: cells[1] ?? '' })
    row++
  }
  return rows
}
