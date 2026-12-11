import { Component, useCallback, useEffect, useRef, useState, type ErrorInfo, type FormEvent, type SetStateAction, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { CalendarDays, ChevronDown, ChevronRight, CircleHelp, Clock3, Copy, House, LogOut, MapPin, Menu, Megaphone, Package, Pencil, Plus, Settings2, Star, Trash2, UserRound, X, Zap } from 'lucide-react'
import { Calendar, ScheduleCard } from './Calendar'
import { Today } from './Today'
import { History } from './History'
import { CommunityPicker, ProfileFields, demoCommunities, demoId, demoProfile, newCommunityId, presetCommunityIds, readProfile, type Account, type Community } from './Communities'
import { Manual, defaultManual, type ManualItem } from './Manual'
import { Basketball, ClubMark, OpenBook } from './icons'
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, updatePassword } from 'firebase/auth'
import { createCommunityDirectory, deleteMemberProfile, firebaseAuth, firebaseConfigured, hashSecret, loadCommunityDirectory, loadCommunityState, loadMemberProfile, releaseMemberName, reserveMemberName, saveAdminConfig, saveCommunityState, saveMemberProfile, subscribeAdminConfig, subscribeCommunityState, updateCommunityDirectory, type AdminConfig } from './firebase'
import { addPerson, asDate, communitySchedules, communitySession, dateKey, demoDate, demoEmptyDate, demoSession, emptySession, initialNews, japanDate, japanTime, newSchedule, plannedPeople, schedules, shiftDay, shortDate, uid, type NewsItem, type Person, type Schedule, type Session } from './model'
import '@fontsource-variable/noto-sans-jp'
import './style.css'

type Overlay = 'menu' | 'detail' | 'edit' | 'copy' | 'news' | 'post' | 'profile' | 'gear' | 'rating' | 'feedback' | 'community' | 'gear-reminder' | 'survey-reminder' | 'account' | 'reset' | 'withdraw' | 'switch-community' | 'admin-auth' | 'admin-password' | 'community-name'
type Gear = { id: string; name: string; holder: string; date: string; status: '確認待ち' | '持ち主を募集中' | '保管中'; checked?: string }
type PinResetRequest = { id: string; userName: string; userUid?: string; email?: string; requestedAt: string; status: 'pending' | 'approved' | 'denied' | 'completed'; resolvedAt?: string }
type RatingResponse = { id: string; period: string; value: number; year: string; gender: string; date: string; respondentId: string }
const demoGear: Gear[] = [
  { id: 'gear-first-aid', name: '救急バッグ', holder: '運営', date: '2026-12-01', status: '保管中' },
  { id: 'gear-ball-7-a', name: 'ボール（7号） A袋', holder: '佐々木 蓮', date: '2026-12-06', status: '確認待ち' },
  { id: 'gear-ball-7-b', name: 'ボール（7号） B袋', holder: '山田 琉生', date: '2026-12-06', status: '確認待ち' },
  { id: 'gear-ball-7-c', name: 'ボール（7号） C袋', holder: '', date: '2026-12-06', status: '持ち主を募集中' },
  { id: 'gear-ball-6-a', name: 'ボール（6号） A袋', holder: '林 翔太', date: '2026-12-06', status: '確認待ち' },
  { id: 'gear-ball-6-b', name: 'ボール（6号） B袋', holder: '', date: '2026-12-06', status: '保管中' },
  { id: 'gear-bibs', name: 'ビブス', holder: '運営', date: '2026-12-01', status: '保管中' }
]
const demoRatings: RatingResponse[] = [
  ...[5, 4, 4, 5, 3, 4, 5, 4].map((value, index) => ({ id: 'demo-rating-nov-' + index, period: '2026-11', value, year: ['B1', 'B2', 'B3', 'B4', 'M1', 'M2', 'B2', 'B3'][index], gender: index % 3 === 0 ? '女' : '男', date: '2026-11-30', respondentId: 'demo-' + index })),
  ...[4, 5, 4, 3, 4, 5].map((value, index) => ({ id: 'demo-rating-sep-' + index, period: '2026-09', value, year: ['B1', 'B2', 'B3', 'B4', 'M1', 'M2'][index], gender: index % 2 ? '男' : '女', date: '2026-09-30', respondentId: 'demo-old-' + index }))
]
const pages = [{ id: 'TOP', label: 'ホーム', icon: House }, { id: 'TODAY', label: '今日の練習', icon: Basketball }, { id: 'HISTORY', label: '参加履歴', icon: OpenBook }, { id: 'MANUAL', label: '運営マニュアル', icon: OpenBook }] as const
type Page = typeof pages[number]['id']
const titleMap: Record<Overlay, string> = { menu: 'メニュー', detail: '予定の詳細', edit: '練習・イベントの登録', copy: '予定をコピー', news: 'お知らせ', post: 'NEWSを編集', profile: 'プロフィール', gear: '備品管理', rating: '運営評価', feedback: '匿名問い合わせ', community: 'コミュニティを選択', 'switch-community': 'コミュニティを切り替える', account: 'アカウント', reset: 'PINの再設定', withdraw: '退会の確認', 'gear-reminder': '備品の持ち帰り確認', 'survey-reminder': '運営評価のお願い', 'admin-auth': '管理者認証', 'admin-password': '管理者パスワードの変更', 'community-name': 'コミュニティ設定' }
function readStored<T>(key: string, initial: T) {
  try { const raw = localStorage.getItem('basudo-v1:' + key); return raw ? JSON.parse(raw) as T : initial } catch { return initial }
}
const workspaceScope = (id?: string) => id === demoId ? 'do' : id === '10000002' ? 'second' : id ?? 'directory'
function newsCutoff(today: string) {
  const cutoff = asDate(today)
  cutoff.setMonth(cutoff.getMonth() - 3)
  return dateKey(cutoff)
}
function retainNews(items: NewsItem[], today: string) {
  const cutoff = newsCutoff(today)
  return items.filter(item => !item.date || item.date >= cutoff)
}
function compactNewsDate(date: string) {
  const value = asDate(date)
  return `${value.getMonth() + 1}/${value.getDate()}`
}
function newAdminPassword() {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, value => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[value % 32]).join('')
}
function readPinResetRequests(key: string, fallbackName: string): PinResetRequest[] {
  const stored = readStored<unknown>(key, [])
  if (Array.isArray(stored)) return stored as PinResetRequest[]
  if (stored && typeof stored === 'object' && 'requestedAt' in stored && typeof stored.requestedAt === 'string') {
    const legacy = stored as { requestedAt: string; approved?: boolean }
    return [{ id: 'legacy-' + legacy.requestedAt, userName: fallbackName || 'メンバー', requestedAt: legacy.requestedAt, status: legacy.approved ? 'approved' : 'pending' }]
  }
  return []
}
function readRatingResponses(key: string): RatingResponse[] {
  const stored = readStored<unknown>(key, [])
  if (Array.isArray(stored)) return stored as RatingResponse[]
  if (stored && typeof stored === 'object') return Object.entries(stored).flatMap(([period, value]) => typeof value === 'number' ? [{ id: 'legacy-' + period, period, value, year: '不明', gender: '不明', date: period, respondentId: 'legacy' }] : [])
  return []
}
function firebaseErrorCode(caught: unknown) {
  const code = typeof caught === 'object' && caught && 'code' in caught ? String(caught.code) : caught instanceof Error ? caught.message : ''
  if (code.includes('auth/')) return code.slice(code.indexOf('auth/')).split(/[\s)]+/)[0]
  if (code.includes('permission-denied')) return 'permission-denied'
  if (code.includes('failed-precondition')) return 'failed-precondition'
  if (code.includes('network-request-failed')) return 'network-request-failed'
  return code.split(/[\s)]+/)[0]
}
type CloudStateTarget = { communityId: string; key: string }
function useStored<T,>(key: string, initial: T, normalise?: (value: unknown) => T, cloud?: CloudStateTarget) {
  const safeNormalise = normalise ?? (value => Array.isArray(initial) ? (Array.isArray(value) ? value as T : initial) : value as T)
  const normaliseRef = useRef(safeNormalise)
  normaliseRef.current = safeNormalise
  const [value, setValue] = useState<T>(() => safeNormalise(readStored(key, initial)))
  const latest = useRef(value)
  useEffect(() => {
    if (!cloud) return
    let cancelled = false
    const unsubscribe = subscribeCommunityState<T>(cloud.communityId, cloud.key, remoteValue => {
      if (cancelled || remoteValue === null) {
        if (!cancelled && remoteValue === null) void saveCommunityState(cloud.communityId, cloud.key, latest.current)
        return
      }
      const next = normaliseRef.current(remoteValue)
      latest.current = next
      setValue(next)
      try { localStorage.setItem('basudo-v1:' + key, JSON.stringify(next)) } catch { /* Storage may be disabled. */ }
    }, error => console.warn('[BasuDO] Firestore subscription skipped', cloud.key, error))
    return () => { cancelled = true; unsubscribe() }
  }, [cloud?.communityId, cloud?.key, key])
  const save = useCallback((action: SetStateAction<T>) => {
    const rawNext = typeof action === 'function' ? (action as (previous: T) => T)(latest.current) : action
    const next = normaliseRef.current(rawNext)
    latest.current = next
    try { localStorage.setItem('basudo-v1:' + key, JSON.stringify(next)) } catch { /* Storage may be disabled. */ }
    setValue(next)
    if (cloud) void saveCommunityState(cloud.communityId, cloud.key, next).catch(error => console.warn('[BasuDO] Firestore save skipped', cloud.key, error))
  }, [cloud?.communityId, cloud?.key, key])
  return [value, save] as const
}

function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  return <dialog aria-label={title} className="modal" ref={node => { if (node && !node.open) node.showModal() }} onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="modal-body"><div className="split modal-head"><h2>{title}</h2><button className="icon-button" aria-label="閉じる" onClick={close}><X size={21}/></button></div>{children}</div>
  </dialog>
}

/**
 * Keep a broken render from looking like a network failure.  In the hosted
 * browser it is much more useful to show the actual exception than a blank
 * page, and the retry button also clears a transient HMR/localStorage state.
 */
class AppErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[BasuDO] render failed', error, info)
  }

  render() {
    if (!this.state.error) return this.props.children
    return <main className="app-crash" role="alert">
      <div className="app-crash-card">
        <p className="section-kicker">DO!</p>
        <h1>画面の読み込みに失敗しました</h1>
        <p>通信ではなく、アプリの表示処理でエラーが発生しています。下のエラーをそのまま送ってください。</p>
        <pre>{this.state.error.message || String(this.state.error)}</pre>
        <button className="primary" onClick={() => window.location.reload()}>再読み込み</button>
      </div>
    </main>
  }
}

function App() {
  const [communities, setCommunities] = useStored('communities', demoCommunities)
  const [recent, setRecent] = useStored<string[]>('recent-communities', [])
  const [owned, setOwned] = useStored<string[]>('owned-communities', [])
  const [savedId, setSavedId] = useStored<string | null>('community-session', null)
  const [page, setPage] = useState<Page>('TOP')
  const [overlay, setOverlay] = useState<Overlay>()
  function navigate(next: Page) { setPage(next); setOverlay(undefined); window.scrollTo(0, 0) }
  // Community identity is always its unique 8-digit ID.  The display name is
  // editable and must never be used as a lookup key (two communities may
  // intentionally have the same name).
  const active = communities.find(item => item.id === savedId)
  const demoCommunity = Boolean(active?.id && presetCommunityIds.has(active.id))
  const scope = workspaceScope(active?.id)
  useEffect(() => {
    // Upgrade the built-in portfolio presets once for browsers that already
    // had the older “バス同” sample cached in localStorage.
    const marker = 'preset-data-v3'
    if (readStored<boolean>(marker, false)) return
    setCommunities(items => {
      const merged = [...items]
      for (const preset of demoCommunities) {
        const index = merged.findIndex(item => item.id === preset.id)
        if (index < 0) merged.push(preset)
        else if (preset.id === demoId || preset.id === '10000002') merged[index] = { ...merged[index], name: preset.name, memberCount: preset.memberCount }
      }
      return merged
    })
    try { localStorage.setItem('basudo-v1:' + marker, JSON.stringify(true)) } catch { /* Storage may be disabled. */ }
  }, [setCommunities])
  async function findRemoteCommunity(id: string): Promise<Community | null> {
    if (!firebaseConfigured) return null
    const remote = await loadCommunityDirectory(id)
    return remote ? { id, name: remote.name, passwordHash: remote.passwordHash, memberCount: remote.memberCount } : null
  }
  async function verifyCommunityPassword(password: string, community: Community) {
    if (community.passwordHash) return await hashSecret(password) === community.passwordHash
    return password === community.password
  }
  function enter(id: string, switching = false, discovered?: Community) {
    if (discovered) setCommunities(items => items.some(item => item.id === discovered.id) ? items.map(item => item.id === discovered.id ? { ...item, ...discovered } : item) : [...items, discovered])
    setRecent(items => [id, ...items.filter(item => item !== id)])
    setSavedId(id)
    navigate('TOP')
    if (switching) setOverlay('account')
  }
  function exit(withdraw: boolean) {
    if (withdraw && active) {
      setRecent(items => items.filter(id => id !== active.id))
      setOwned(items => items.filter(id => id !== active.id))
    }
    setSavedId(null)
    navigate('TOP')
    setOverlay('community')
  }
  async function create(name: string, password: string) {
    const id = newCommunityId(communities)
    setCommunities(items => [...items, { id, name, password }])
    setOwned(items => [...items, id])
    enter(id)
    if (firebaseAuth?.currentUser) {
      const passwordHash = await hashSecret(password)
      const created = await createCommunityDirectory(id, { name, passwordHash, memberCount: 0, createdBy: firebaseAuth.currentUser.uid }).catch(error => { console.warn('[BasuDO] community directory create skipped', error); return false })
      if (!created) console.warn('[BasuDO] community ID collision or directory write denied', id)
    }
  }
  function renameCommunity(id: string, name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    setCommunities(items => items.map(item => item.id === id ? { ...item, name: trimmed } : item))
  }
  useEffect(() => {
    if (active && savedId !== active.id) {
      setSavedId(active.id)
      setRecent(items => [active.id, ...items.filter(id => id !== active.id)])
    }
  }, [active, savedId, setSavedId, setRecent])
  return <Workspace key={scope} {...{ active, communities, recent, enter, exit, create, renameCommunity, findRemoteCommunity, verifyCommunityPassword, page, navigate, overlay, setOverlay, scope, demoCommunity }}/>
}

function Workspace({ active, communities, recent, enter, exit, create, renameCommunity, findRemoteCommunity, verifyCommunityPassword, page, navigate, overlay, setOverlay, scope, demoCommunity }: {
  active?: Community; communities: Community[]; recent: string[]; enter: (id: string, switching?: boolean, discovered?: Community) => void; exit: (withdraw: boolean) => void
  create: (name: string, password: string) => void; renameCommunity: (id: string, name: string) => void; findRemoteCommunity: (id: string) => Promise<Community | null>; verifyCommunityPassword: (password: string, community: Community) => Promise<boolean>; page: Page; navigate: (page: Page) => void
  overlay?: Overlay; setOverlay: (overlay?: Overlay) => void; scope: string; demoCommunity: boolean
}) {
  const community = active?.name
  const [account, setAccount] = useStored<Account | null>(scope + ':account', null)
  const [accountSession, setAccountSession] = useStored(scope + ':account-session', false)
  const cloudCommunityId = firebaseConfigured && !demoCommunity && accountSession && active?.id ? active.id : undefined
  const cloudState = (key: string): CloudStateTarget | undefined => cloudCommunityId ? { communityId: cloudCommunityId, key } : undefined
  const presetEvents = scope === 'second' ? communitySchedules : schedules
  const presetSession = scope === 'second' ? communitySession : demoSession
  const presetScope = demoCommunity ? scope + '-v2' : scope
  const seededCommunity = demoCommunity || scope === 'second'
  const [events, setEvents] = useStored(presetScope + ':events', seededCommunity ? presetEvents : [], undefined, cloudState('events'))
  const [news, setNews] = useStored(presetScope + ':news', seededCommunity ? initialNews : [], undefined, cloudState('news'))
  const demoPracticeId = presetEvents.find(event => event.kind === 'practice' && event.date === demoDate)?.id ?? 'practice-0'
  const [sessions, setSessions] = useStored<Record<string, Session>>(presetScope + ':sessions', seededCommunity ? { [demoCommunity ? demoPracticeId : (presetEvents.find(event => event.kind === 'practice')?.id ?? 'practice-0')]: presetSession } : {}, undefined, cloudState('sessions'))
  const [gear, setGear] = useStored<Gear[]>(scope + ':gear', seededCommunity ? demoGear : [], undefined, cloudState('gear'))
  // Every community starts with the app's core operating guide. Community
  // specific additions/deletions are then persisted independently.
  const [manualItems, setManualItems] = useStored<ManualItem[]>(scope + ':manual', defaultManual, undefined, cloudState('manual'))
  const [inquiries, setInquiries] = useStored<{ id: string; text: string; date: string }[]>(scope + ':inquiries', [], undefined, cloudState('inquiries'))
  const [dismissed, setDismissed] = useState<string[]>([])
  const [dismissedSurveys, setDismissedSurveys] = useStored<string[]>(scope + ':dismissed-surveys', [], undefined, cloudState('dismissed-surveys'))
  const [ratings, setRatings] = useStored<RatingResponse[]>(scope + ':ratings', seededCommunity ? demoRatings : readRatingResponses(scope + ':ratings'), value => Array.isArray(value) ? value as RatingResponse[] : readRatingResponses(scope + ':ratings'), cloudState('ratings'))
  const [ratingLocalId] = useStored<string>(scope + ':rating-respondent', uid())
  const ratingRespondentId = account?.uid ?? ratingLocalId
  useEffect(() => {
    // Existing browsers may already have an older local demo saved. Add the
    // richer equipment and evaluation examples once without overwriting any
    // edits the user has made to those records.
    if (!demoCommunity) return
    const markerKey = scope + ':demo-seed-v2'
    if (readStored<boolean>(markerKey, false)) return
    setGear(items => {
      const existing = new Set(items.map(item => item.id))
      return [...items, ...demoGear.filter(item => !existing.has(item.id))]
    })
    setRatings(items => {
      const existing = new Set(items.map(item => item.id))
      return [...items, ...demoRatings.filter(item => !existing.has(item.id))]
    })
    try { localStorage.setItem('basudo-v1:' + markerKey, JSON.stringify(true)) } catch { /* Storage may be disabled. */ }
  }, [demoCommunity, scope, setGear, setRatings])
  useEffect(() => {
    // Older demo data was generated relative to the real clock. Move the
    // built-in records to the fixed demo dates once, while keeping any edits
    // made to their titles, places, or counts.
    if (!demoCommunity) return
    const markerKey = scope + ':demo-fixed-date-v1'
    if (readStored<boolean>(markerKey, false)) return
    const seededEventIds = new Set(presetEvents.map(item => item.id))
    setEvents(items => {
      const existing = new Map(items.filter(item => seededEventIds.has(item.id)).map(item => [item.id, item]))
      const seeds = presetEvents.map(seed => ({ ...seed, ...(existing.get(seed.id) ?? {}), date: seed.date }))
      return [...items.filter(item => !seededEventIds.has(item.id)), ...seeds]
    })
    const seededNewsIds = new Set(initialNews.map(item => item.id))
    setNews(items => {
      const existing = new Map(items.filter(item => seededNewsIds.has(item.id)).map(item => [item.id, item]))
      const seeds = initialNews.map(seed => ({ ...seed, ...(existing.get(seed.id) ?? {}), date: seed.date }))
      return [...items.filter(item => !seededNewsIds.has(item.id)), ...seeds]
    })
    setSessions(items => items[demoPracticeId]?.people.length ? items : { ...items, [demoPracticeId]: demoSession })
    try { localStorage.setItem('basudo-v1:' + markerKey, JSON.stringify(true)) } catch { /* Storage may be disabled. */ }
  }, [demoCommunity, demoPracticeId, presetEvents, scope, setEvents, setNews, setSessions])
  useEffect(() => {
    // Ensure the fixed 12/10 demo practice starts with a full checked-in
    // roster even for browsers that already had an older demo session saved.
    if (!demoCommunity) return
    const markerKey = scope + ':demo-session-v1'
    if (readStored<boolean>(markerKey, false)) return
    setSessions(items => items[demoPracticeId]?.people.length ? items : { ...items, [demoPracticeId]: demoSession })
    try { localStorage.setItem('basudo-v1:' + markerKey, JSON.stringify(true)) } catch { /* Storage may be disabled. */ }
  }, [demoCommunity, demoPracticeId, scope, setSessions])
  useEffect(() => {
    // The demo match board is intentionally refreshed once so browsers that
    // opened an earlier layout also receive the adjacent 1-vs-2 / 3-vs-4
    // court arrangement used by the current mobile design.
    if (!demoCommunity) return
    const markerKey = scope + ':demo-match-layout-v2'
    if (readStored<boolean>(markerKey, false)) return
    setSessions(items => {
      const current = items[demoPracticeId]
      if (!current) return { ...items, [demoPracticeId]: demoSession }
      return { ...items, [demoPracticeId]: { ...current, draft: demoSession.draft, published: demoSession.published } }
    })
    try { localStorage.setItem('basudo-v1:' + markerKey, JSON.stringify(true)) } catch { /* Storage may be disabled. */ }
  }, [demoCommunity, demoPracticeId, scope, setSessions])
  useEffect(() => {
    // Older demo sessions may contain only the person used during a previous
    // walkthrough. Keep 12/10 ready for several matches by filling it once
    // with the full checked-in demo roster, while preserving extra local users.
    if (!demoCommunity) return
    const markerKey = scope + ':demo-session-v2'
    if (readStored<boolean>(markerKey, false)) return
    setSessions(items => {
      const current = items[demoPracticeId]
      if (!current || current.people.length >= demoSession.people.length) return items
      const seededIds = new Set(demoSession.people.map(person => person.id))
      const extras = current.people.filter(person => !seededIds.has(person.id))
      const people = [...demoSession.people, ...extras]
      return { ...items, [demoPracticeId]: { ...current, people, teams: Math.max(current.teams, demoSession.teams), attendees: [...new Set([...(current.attendees ?? []), ...people.map(person => person.name)])] } }
    })
    try { localStorage.setItem('basudo-v1:' + markerKey, JSON.stringify(true)) } catch { /* Storage may be disabled. */ }
  }, [demoCommunity, demoPracticeId, scope, setSessions])
  const [accountFlow, setAccountFlow] = useState<'register' | 'login'>(account ? 'login' : 'register')
  const signedIn = !!account && accountSession
  // Keep the demo community reproducible for portfolio reviews; real
  // communities receive a fresh password on first use.
  const adminSeed = useRef(demoCommunity ? 'BASUDO-7K4Q9' : newAdminPassword())
  const [adminPassword, setAdminPassword] = useStored(scope + ':admin-password', adminSeed.current)
  const [adminSession, setAdminSession] = useStored(scope + ':admin-session', false)
  const [adminMembers, setAdminMembers] = useStored<string[]>(scope + ':admin-members', [])
  const [adminConfig, setAdminConfig] = useState<AdminConfig | null>(null)
  const [adminConfigLoading, setAdminConfigLoading] = useState(false)
  const admin = signedIn && adminSession
  const profile = account?.profile ?? { ...demoProfile, name: '' }
  const adminMemberId = account?.uid ?? profile.name
  const [communityNameDraft, setCommunityNameDraft] = useState(active?.name ?? '')
  const [pinResetRequests, setPinResetRequests] = useStored<PinResetRequest[]>(scope + ':pin-reset', readPinResetRequests(scope + ':pin-reset', profile.name), value => Array.isArray(value) ? value as PinResetRequest[] : readPinResetRequests(scope + ':pin-reset', profile.name), cloudState('pin-reset'))
  const [demoDateMode, setDemoDateMode] = useStored<'practice' | 'empty'>('demo-date-mode', 'practice', value => value === 'empty' ? 'empty' : 'practice')
  const [demoClock, setDemoClock] = useStored('demo-check-in-hour', false)
  const [clock, setClock] = useState(new Date())
  const demoToday = demoDateMode === 'practice' ? demoDate : demoEmptyDate
  const initialToday = demoCommunity ? demoToday : japanDate(clock)
  const [selected, setSelected] = useState(initialToday)
  const [month, setMonth] = useState(() => asDate(selected))
  const [eventId, setEventId] = useState('')
  const [activePractice, setActivePractice] = useState('')
  const [draft, setDraft] = useState<Schedule>(() => newSchedule(selected))
  const [post, setPost] = useState<NewsItem>(initialNews[1])
  const [showAllNews, setShowAllNews] = useState(false)
  const [copies, setCopies] = useState<string[]>([])
  const [copyMonth, setCopyMonth] = useState(month)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [stars, setStars] = useState(0)
  const [gearEdit, setGearEdit] = useState('')
  const [gearName, setGearName] = useState('')
  const [newGearName, setNewGearName] = useState('')
  const [feedback, setFeedback] = useState('')
  const now = demoClock ? '19:10' : japanTime(clock)
  const today = demoCommunity ? demoToday : japanDate(clock)
  const self = { id: signedIn ? 'me' : 'visitor', name: profile.name, gender: profile.gender }
  const todayEvents = events.filter(event => event.kind === 'practice' && event.date === today).sort((a,b) => a.start.localeCompare(b.start))
  const practice = todayEvents.find(event => event.id === activePractice) ?? todayEvents.find(event => now >= event.start && now <= event.end) ?? todayEvents[0]
  const session = (practice && sessions[practice.id]) || emptySession
  const isSameResetUser = (request: PinResetRequest) => Boolean(
    account?.uid && request.userUid ? account.uid === request.userUid :
    account?.email && request.email ? account.email === request.email :
    request.userName === profile.name
  )
  const currentPinReset = [...pinResetRequests].reverse().find(request => isSameResetUser(request) && request.status !== 'completed')
  const pendingPinResetRequests = pinResetRequests.filter(request => request.status === 'pending')
  const pendingGear = gear.find(item => item.holder && item.holder === profile.name && item.status === '確認待ち' && !dismissed.includes(item.id))
  const detail = events.find(event => event.id === eventId)
  const period = today.slice(0,4) + '-' + Math.ceil(Number(today.slice(5,7)) / 2)
  const answer = ratings.find(item => item.period === period && (item.respondentId === ratingRespondentId || item.respondentId === ratingLocalId))
  const ratingPeriods = [...new Set(ratings.map(item => item.period))].sort().reverse()
  const surveyDismissalKey = 'survey-' + ratingRespondentId + '-' + period
  const autoOverlay = !signedIn ? undefined : pendingGear ? 'gear-reminder' : !answer && !dismissedSurveys.includes(surveyDismissalKey) ? 'survey-reminder' : undefined
  const visibleOverlay = overlay ?? autoOverlay
  const currentPage = page
  const participants = detail ? plannedPeople(detail, self) : []
  const men = participants.filter(person => person.gender === '男' || person.gender === '男子').length
  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 15000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    if (!demoCommunity) return
    setSelected(demoToday)
    setMonth(asDate(demoToday))
    setCopyMonth(asDate(demoToday))
    setEventId('')
    setActivePractice('')
  }, [demoCommunity, demoToday])
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3500)
    return () => window.clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    const key = scope + ':admin-password'
    if (!readStored<string | null>(key, null)) setAdminPassword(adminPassword)
  }, [scope])
  useEffect(() => {
    // Older local workspaces were created before the built-in guide existed.
    // Seed those once, while still allowing an administrator to intentionally
    // delete every item afterwards.
    const markerKey = scope + ':manual-core-seeded'
    if (readStored<boolean>(markerKey, false)) return
    const stored = readStored<unknown>(scope + ':manual', null)
    if (!Array.isArray(stored) || stored.length === 0) setManualItems(defaultManual)
    try { localStorage.setItem('basudo-v1:' + markerKey, JSON.stringify(true)) } catch { /* Storage may be disabled. */ }
  }, [scope, setManualItems])
  useEffect(() => {
    if (!firebaseAuth || !active?.id) return
    return onAuthStateChanged(firebaseAuth, user => {
      if (!user) {
        setAccountSession(false)
        return
      }
      void loadMemberProfile(active.id, user.uid).then(savedProfile => {
        if (!savedProfile) {
          setAccountSession(false)
          return
        }
        setAccount({ profile: savedProfile, pin: '', email: user.email ?? undefined, uid: user.uid })
        setAccountSession(true)
      }).catch(error => console.warn('[BasuDO] auth profile restore skipped', error))
    })
  }, [active?.id, setAccount, setAccountSession])
  useEffect(() => {
    if (demoCommunity || !firebaseConfigured || !signedIn || !active?.id) {
      setAdminConfig(null)
      return
    }
    let cancelled = false
    setAdminConfigLoading(true)
    const unsubscribe = subscribeAdminConfig(active.id, config => {
      if (cancelled) return
      setAdminConfig(config)
      if (config) setAdminMembers(config.adminUids)
      setAdminConfigLoading(false)
    }, error => {
      console.warn('[BasuDO] admin config subscription skipped', error)
      if (!cancelled) setAdminConfigLoading(false)
    })
    return () => { cancelled = true; unsubscribe() }
  }, [active?.id, demoCommunity, firebaseConfigured, signedIn, setAdminMembers])
  useEffect(() => {
    setCommunityNameDraft(active?.name ?? '')
  }, [active?.id, active?.name])
  useEffect(() => {
    if (demoCommunity || !firebaseConfigured || !signedIn || !active?.id) return
    let cancelled = false
    const unsubscribe = subscribeCommunityState<{ name?: string }>(active.id, 'community-meta', value => {
      if (cancelled || !value?.name || value.name === active.name) return
      renameCommunity(active.id!, value.name)
    }, error => console.warn('[BasuDO] community metadata subscription skipped', error))
    return () => { cancelled = true; unsubscribe() }
  }, [active?.id, active?.name, demoCommunity, firebaseConfigured, renameCommunity, signedIn])
  useEffect(() => {
    const retained = retainNews(news, today)
    if (retained.length !== news.length) {
      setNews(retained)
      if (showAllNews) setShowAllNews(false)
    }
  }, [today])
  useEffect(() => {
    if (!community) return
    const completed = events.filter(event => event.kind === 'practice' && event.date + event.end < today + now)
    const needsConfirmation = (item: Gear) => item.holder && item.status === '保管中' && completed.some(event => {
      const lastUpdate = item.checked?.length === 15 ? item.checked : (item.checked ?? item.date) + '23:59'
      const attendance = sessions[event.id]
      const wasPresent = (item.holder === profile.name && event.attended) || attendance?.attendees?.includes(item.holder) || attendance?.people.some(person => person.name === item.holder)
      return wasPresent && event.date + event.start > lastUpdate
    })
    if (gear.some(needsConfirmation)) setGear(gear.map(item => needsConfirmation(item) ? { ...item, status: '確認待ち' } : item))
  }, [today, now, events, sessions, profile.name, gear, setGear, community])

  function open(which?: Overlay) { setError(''); setOverlay(which) }
  function closeModal() {
    if (visibleOverlay === 'gear-reminder' && pendingGear) setDismissed(items => [...items, pendingGear.id])
    if (visibleOverlay === 'survey-reminder' || (visibleOverlay === 'rating' && !answer)) setDismissedSurveys(items => items.includes(surveyDismissalKey) ? items : [...items, surveyDismissalKey])
    open()
  }
  function rsvp(event: Schedule) {
    if (!signedIn) { open('account'); return }
    setEvents(items => items.map(item => item.id === event.id ? { ...item, going: !item.going } : item))
    setToast(event.going ? '参加を取り消しました' : '参加登録しました')
  }
  function announce(title: string, body: string, kind: NewsItem['kind'], targetDates: string | string[] = today) {
    const dates = Array.isArray(targetDates) ? targetDates : [targetDates]
    const targetLabel = dates.filter(Boolean).map(compactNewsDate).join(',')
    const action = title.includes('変更') ? '変更されました' : '追加されました'
    const message = targetLabel ? `${targetLabel}の予定が${action}。\n${body}` : body
    setNews(items => kind === 'practice' && items.some(item => item.kind === 'practice' && item.date === today) ? items : [{ id: uid(), title, body: message, date: today, kind, ...(kind === 'practice' ? { targetDates: dates } : {}) }, ...items])
  }
  useEffect(() => {
    if (!community || !today.endsWith('-04-01')) return
    const title = '学年情報の更新について'
    if (!news.some(item => item.date === today && item.title === title)) {
      setNews(items => [{ id: uid(), title, body: '年度が変わりました。必要に応じてプロフィールの学年を変更してください。', date: today, kind: 'manual' }, ...items])
    }
  }, [community, news, setNews, today])
  function editEvent(event: Schedule) { setDraft(event); open('edit') }
  function showEvent(event: Schedule) { setEventId(event.id); open('detail') }
  function copyEvent(id: string, date?: string) {
    const source = events.find(event => event.id === id)
    if (!source) return
    setEventId(id); setCopies(date && date !== source.date ? [date] : []); setCopyMonth(asDate(date ?? source.date)); open('copy')
  }
  function saveEvent(event: FormEvent) {
    event.preventDefault()
    const memo = draft.kind === 'memo'
    if (memo && !draft.note.trim()) { setError('メモを入力してください。'); return }
    if (!memo && (!draft.title.trim() || !draft.place.trim())) { setError('タイトルと場所を入力してください。'); return }
    if (!memo && draft.start >= draft.end) { setError('終了時刻は開始時刻より後にしてください。'); return }
    const saved: Schedule = memo
      ? { ...draft, id: draft.id || uid(), title: 'メモ', start: '', end: '', place: '', note: draft.note.trim(), count: 0, going: false, attended: false }
      : { ...draft, id: draft.id || uid(), title: draft.title.trim(), place: draft.place.trim() }
    setEvents(items => draft.id ? items.map(item => item.id === draft.id ? saved : item) : [...items, saved])
    if (saved.kind === 'practice' || events.some(item => item.id === saved.id && item.kind === 'practice')) announce(draft.id ? '練習日程が変更されました' : '練習日程が追加されました', 'カレンダーから練習日程をご確認ください。', 'practice', saved.date)
    setSelected(draft.date); setMonth(asDate(draft.date)); setToast(memo ? 'メモを保存しました' : '予定を保存しました'); open()
  }
  function deletePractice(event: Schedule) {
    if (!admin || event.kind !== 'practice') return
    if (!window.confirm('本当にこの練習日程を削除しますか？')) return
    setEvents(items => items.filter(item => item.id !== event.id))
    setSessions(items => { const next = { ...items }; delete next[event.id]; return next })
    setEventId(''); open(); setToast('練習を削除しました')
  }
  function saveCopies() {
    if (!detail || !copies.length) return
    setEvents(items => [...items, ...copies.map(date => ({ ...detail, id: uid(), date, count: 0, going: false, attended: false }))])
    if (detail.kind === 'practice') announce('練習日程が追加されました', 'カレンダーから練習日程をご確認ください。', 'practice', copies)
    setSelected(copies[0]); setMonth(asDate(copies[0])); setToast(copies.length + '日分コピーしました'); open()
  }
  function updateSession(next: Session) {
    if (practice) setSessions(items => {
      const previous = items[practice.id]
      const attendees = [...new Set([...(previous?.attendees ?? []), ...(previous?.people ?? []).map(person => person.name), ...next.people.map(person => person.name)])]
      return { ...items, [practice.id]: { ...next, attendees } }
    })
  }
  function checkIn(manual = false) {
    if (!signedIn) { open('account'); return }
    if (!practice || session.people.some(person => person.id === self.id) || (!manual && (now < practice.start || now > practice.end))) return
    updateSession(addPerson(session, self))
    setEvents(items => items.map(item => item.id === practice.id ? { ...item, attended: true } : item))
    setToast('チェックインしました')
  }
  function toggleParticipation() {
    if (!signedIn) { open('account'); return }
    const me = session.people.find(person => person.id === self.id)
    if (!me) return
    const withoutMe = { ...session, people: session.people.filter(person => person.id !== self.id) }
    updateSession(addPerson(withoutMe, { ...self, sittingOut: !me.sittingOut }))
    setToast(me.sittingOut ? '練習参加に変更しました' : 'チームから外れました。出席は記録済みです')
  }
  function claim(item: Gear, holder: string, status: Gear['status'] = '保管中') {
    if (!signedIn) { open('account'); return }
    setGear(gear.map(entry => entry.id === item.id ? { ...entry, holder, status, date: today, checked: today + now } : entry))
    if (status === '持ち主を募集中' && item.status !== status) announce(item.name + 'を持ち帰った方へ', '備品管理で「私が持ち帰りました」を押してください。', 'gear')
    setToast('備品の状態を更新しました'); setGearEdit('')
  }
  function addGear(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newGearName.trim()
    if (!name) return
    setGear(items => [...items, { id: uid(), name, holder: '', status: '持ち主を募集中', date: today }])
    setNewGearName(''); setToast('備品を追加しました')
  }
  function removeGear(item: Gear) {
    if (!admin || !window.confirm('本当にこの備品を削除しますか？')) return
    setGear(items => items.filter(entry => entry.id !== item.id))
    setToast(item.name + 'を削除しました')
  }
  function removeInquiry(item: { id: string }) {
    if (!admin || !window.confirm('本当にこの問い合わせを削除しますか？')) return
    setInquiries(items => items.filter(entry => entry.id !== item.id))
    setToast('問い合わせを削除しました')
  }
  async function leave(permanently: boolean) {
    if (permanently && admin && adminMembers.length < 2) {
      setError('管理者が1人のため退会できません。先に別の管理者を追加してください。')
      return
    }
    if (permanently) {
      if (admin) {
        const nextMembers = adminMembers.filter(memberId => memberId !== adminMemberId)
        setAdminMembers(nextMembers)
        setAdminSession(false)
        if (!demoCommunity && active?.id) {
          const nextConfig = { passwordHash: adminConfig?.passwordHash ?? await hashSecret(adminPassword), adminUids: nextMembers }
          setAdminConfig(nextConfig)
          await saveAdminConfig(active.id, nextConfig).catch(error => console.warn('[BasuDO] admin role update skipped', error))
        }
      }
      setAccount(null)
      setRatings([])
      setPinResetRequests(items => items.filter(request => !isSameResetUser(request)))
      setEvents(items => items.map(item => ({ ...item, going: false, attended: false })))
      setSessions(items => Object.fromEntries(Object.entries(items).map(([id, value]) => [id, {
        ...value, attendees: value.attendees?.filter(name => name !== profile.name), people: value.people.filter(person => person.id !== 'me')
      }])))
      if (profile.name) setGear(gear.map(item => item.holder === profile.name ? { ...item, holder: '', status: '持ち主を募集中' } : item))
      if (!demoCommunity && active?.id && account?.uid) await releaseMemberName(active.id, account.uid, profile.name).catch(error => console.warn('[BasuDO] member name release skipped', error))
    }
    setAccountSession(false)
    exit(permanently)
  }
  async function relinquishAdmin() {
    if (!admin) return
    if (adminMembers.length < 2) {
      setError('管理者が1人の間は管理者を終了できません。')
      return
    }
    const nextMembers = adminMembers.filter(memberId => memberId !== adminMemberId)
    setAdminMembers(nextMembers)
    setAdminSession(false)
    if (!demoCommunity && active?.id) {
      const nextConfig = { passwordHash: adminConfig?.passwordHash ?? await hashSecret(adminPassword), adminUids: nextMembers }
      setAdminConfig(nextConfig)
      await saveAdminConfig(active.id, nextConfig).catch(error => console.warn('[BasuDO] admin role update skipped', error))
    }
    setError(''); setToast('管理者を終了しました'); open()
  }
  async function accountSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const data = new FormData(event.currentTarget)
    const pin = String(data.get('pin'))
    const email = String(data.get('email') ?? '').trim()
    const loggingIn = !!account || (firebaseAuth && accountFlow === 'login')
    try {
      if (loggingIn) {
        if (firebaseAuth && (account?.email || email)) {
          const loginEmail = email || account?.email || ''
          const credential = await signInWithEmailAndPassword(firebaseAuth, loginEmail, pin)
          const savedProfile = account?.profile ?? await loadMemberProfile(active?.id ?? scope, credential.user.uid)
          if (!savedProfile) { setError('このメールアドレスのプロフィールが見つかりません。'); return }
          setAccount({ profile: savedProfile, pin: '', email: loginEmail, uid: credential.user.uid })
        } else if (account && account.pin !== pin) { setError('PINが違います。'); return }
      } else {
        const next = readProfile(data)
        if (!next.name || !/^[0-9]{6,8}$/.test(pin)) { setError(firebaseConfigured ? '名前と6〜8桁のPINを入力してください。' : '名前と4〜8桁のPINを入力してください。'); return }
        const duplicateName = Object.values(sessions).some(value => value.people.some(person => person.name.trim() === next.name))
        if (duplicateName) {
          setError('同じコミュニティに同じ名前のメンバーがいます。名字や（区別）を付けてください。')
          return
        }
        if (firebaseAuth) {
          if (!email) { setError('メールアドレスを入力してください。'); return }
          const credential = await (async () => {
            try {
              return await createUserWithEmailAndPassword(firebaseAuth, email, pin)
            } catch (caught) {
              // Firebase Auth users are global to the project. Reuse the same
              // account when this member is joining another community.
              if (firebaseErrorCode(caught) === 'auth/email-already-in-use') return signInWithEmailAndPassword(firebaseAuth, email, pin)
              throw caught
            }
          })()
          if (firebaseConfigured && active?.id) {
            await saveMemberProfile(active.id, credential.user.uid, next)
            const reserved = await reserveMemberName(active.id, credential.user.uid, next.name)
            if (!reserved) {
              await deleteMemberProfile(active.id, credential.user.uid).catch(error => console.warn('[BasuDO] duplicate profile cleanup skipped', error))
              setError('同じコミュニティに同じ名前のメンバーがいます。名字や（区別）を付けてください。')
              return
            }
          }
          // A community can be created before the creator registers an
          // account. Publish its ID directory entry at the first account
          // registration so other devices can find it by ID.
          if (!demoCommunity && active?.id && active.password) {
            const created = await createCommunityDirectory(active.id, {
              name: active.name,
              passwordHash: await hashSecret(active.password),
              memberCount: active.memberCount ?? 0,
              createdBy: credential.user.uid
            }).catch(error => { console.warn('[BasuDO] delayed community directory create skipped', error); return false })
            // "同好会" is a real cloud community, not a second local demo.
            // Seed only missing documents so an existing community is never
            // overwritten when a later member joins.
            if (active.id === '10000002') {
              const firstPractice = communitySchedules.find(item => item.kind === 'practice')
              const seed = [
                ['events', communitySchedules],
                ['sessions', firstPractice ? { [firstPractice.id]: communitySession } : {}],
                ['news', initialNews],
                ['gear', demoGear],
                ['ratings', demoRatings],
                ['manual', defaultManual]
              ] as const
              await Promise.all(seed.map(async ([key, value]) => {
                if (await loadCommunityState(active.id, key) === null) await saveCommunityState(active.id, key, value)
              })).catch(error => console.warn('[BasuDO] cloud community seed skipped', error))
            }
          }
          setAccount({ profile: next, pin: '', email, uid: credential.user.uid })
        } else setAccount({ profile: next, pin })
      }
    } catch (caught) {
      const authError = firebaseErrorCode(caught)
      setError(authError === 'auth/email-already-in-use' ? 'このメールアドレスはすでに登録されています。登録時と同じPINで続けてください。' : authError === 'auth/invalid-email' ? 'メールアドレスの形式を確認してください。' : authError === 'auth/weak-password' ? 'PINは6〜8桁の数字で設定してください。' : authError === 'auth/api-key-not-valid' ? 'FirebaseのWeb APIキーが正しくありません。.env.localのVITE_FIREBASE_API_KEYをFirebaseコンソールの設定と一致させてください。' : authError === 'auth/operation-not-allowed' ? 'FirebaseのAuthenticationでメール／パスワード認証が有効になっていません。' : authError === 'auth/configuration-not-found' ? 'Firebase Authenticationの設定が見つかりません。Firebaseコンソールの設定を確認してください。' : authError === 'auth/network-request-failed' ? 'ネットワーク接続を確認してください。' : authError === 'auth/invalid-credential' ? 'メールアドレスまたはPINが違います。' : authError === 'auth/too-many-requests' ? '試行回数が多すぎます。少し時間をおいてください。' : authError === 'permission-denied' ? 'プロフィール保存がFirestoreのルールで拒否されました。Firestore Rulesを公開済みか確認してください。' : 'アカウント処理に失敗しました。Firebaseのエラーコード: ' + (authError || '不明'))
      return
    }
    setAccountSession(true)
    open()
  }
  function requestPinReset() {
    if (!account) return
    if (currentPinReset?.status === 'pending' || currentPinReset?.status === 'approved') {
      setToast(currentPinReset.status === 'approved' ? 'PIN再設定の許可は出ています。新しいPINを設定してください。' : 'すでにPIN再設定を申請しています。')
      return
    }
    setPinResetRequests(items => [...items, { id: uid(), userName: profile.name, userUid: account.uid, email: account.email, requestedAt: today, status: 'pending' }])
    setToast('運営へのPIN再設定申請を記録しました。LINEでも連絡してください。')
    open()
  }
  async function resetPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!account || currentPinReset?.status !== 'approved') return
    const data = new FormData(event.currentTarget)
    const nextPin = String(data.get('newPin'))
    const confirmPin = String(data.get('confirmPin'))
    if (!/^[0-9]{4,8}$/.test(nextPin)) { setError('新しいPINは4〜8桁の数字にしてください。'); return }
    if (nextPin !== confirmPin) { setError('確認用PINが一致しません。'); return }
    try {
      if (firebaseAuth?.currentUser) await updatePassword(firebaseAuth.currentUser, nextPin)
    } catch (caught) {
      const authError = firebaseErrorCode(caught)
      setError(authError === 'auth/requires-recent-login' ? '安全のため、いったんログアウトして再ログインしてから再設定してください。' : 'PINの更新に失敗しました。もう一度お試しください。')
      return
    }
    setAccount({ ...account, pin: '' })
    setPinResetRequests(items => items.map(request => request.id === currentPinReset.id ? { ...request, status: 'completed', resolvedAt: today } : request))
    setError(''); setToast('PINを変更しました'); open()
  }
  async function authenticateAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    if (adminConfigLoading) { setError('管理者設定を読み込んでいます。少し待ってください。'); return }
    const passwordHash = await hashSecret(password)
    const valid = adminConfig ? passwordHash === adminConfig.passwordHash : password === adminPassword
    if (!valid) { setError('管理者パスワードが違います。'); return }
    setAdminSession(true)
    const nextMembers = adminMembers.includes(adminMemberId) ? adminMembers : [...adminMembers, adminMemberId]
    setAdminMembers(nextMembers)
    if (!demoCommunity && active?.id) {
      const nextConfig = { passwordHash: adminConfig?.passwordHash ?? passwordHash, adminUids: nextMembers }
      setAdminConfig(nextConfig)
      await saveAdminConfig(active.id, nextConfig).catch(error => console.warn('[BasuDO] admin config save skipped', error))
    }
    setError(''); setToast('管理者として認証しました'); open()
  }
  async function changeAdminPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!admin || adminMembers.length < 2) { setError('管理者が2人以上いる場合のみ変更できます。'); return }
    const data = new FormData(event.currentTarget)
    const next = String(data.get('password') ?? '')
    const confirm = String(data.get('confirm') ?? '')
    if (!/^[A-Za-z0-9-]{8,32}$/.test(next)) { setError('新しいパスワードは英数字とハイフンを含む8〜32文字で入力してください。'); return }
    if (next !== confirm) { setError('確認用パスワードが一致しません。'); return }
    const passwordHash = await hashSecret(next)
    setAdminPassword(next)
    if (!demoCommunity && active?.id) {
      const nextConfig = { passwordHash, adminUids: adminMembers }
      setAdminConfig(nextConfig)
      await saveAdminConfig(active.id, nextConfig).catch(error => console.warn('[BasuDO] admin config save skipped', error))
    }
    setError(''); setToast('管理者パスワードを変更しました'); open()
  }
  async function changeCommunityName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!admin || !active?.id) { setError('コミュニティ名の変更は管理者のみ行えます。'); return }
    const nextName = communityNameDraft.trim()
    if (!nextName) { setError('コミュニティ名を入力してください。'); return }
    if (nextName.length > 48) { setError('コミュニティ名は48文字以内で入力してください。'); return }
    renameCommunity(active.id, nextName)
    if (!demoCommunity && firebaseConfigured && signedIn) {
      await saveCommunityState(active.id, 'community-meta', { name: nextName }).catch(error => console.warn('[BasuDO] community name save skipped', error))
      await updateCommunityDirectory(active.id, { name: nextName }).catch(error => console.warn('[BasuDO] community directory rename skipped', error))
    }
    setError(''); setToast('コミュニティ名を変更しました'); open()
  }
  const moveMonth = (date: Date, amount: number) => new Date(date.getFullYear(), date.getMonth() + amount, 1)
  return <>
    <header className="header"><div className="header-inner">
      <div className="brand"><button className="brand-mark" aria-label="ホーム" onClick={() => community ? navigate('TOP') : open('community')}><ClubMark/></button><button className="community" onClick={() => open(community ? 'switch-community' : 'community')}><span>{community ?? 'コミュニティを選択'}</span><ChevronDown size={15}/></button></div>
      <div className="row controls"><span className="demo-pill"><i/>{demoCommunity ? 'デモモード' : firebaseConfigured ? (signedIn ? 'クラウド同期中' : 'クラウド対応') : 'ローカルモード'}</span>{community && <><button className="icon-button header-icon" aria-label="メニュー" onClick={() => open('menu')}><Menu size={20}/>{gear.some(item => signedIn && item.status === '確認待ち' && item.holder === profile.name) && <i className="alert-dot" aria-label="備品の確認依頼あり"/>}</button></>}</div>
    </div></header>
    <main className="shell">
      {!community ? <section className="card logged-out"><h1>コミュニティを選んでください。</h1><p>参加するコミュニティを選択してください。</p><button className="primary" onClick={() => open('community')}>IDで探す・作成する</button></section> : <>
        <div className="page-title"><h1>{pages.find(item => item.id === currentPage)?.label}</h1><p>{page === 'TOP' ? '練習日程とサークルからのお知らせ' : page === 'TODAY' ? shortDate(today) + 'のチェックインと試合進行' : currentPage === 'MANUAL' ? '後輩への引き継ぎと日々の運営手順' : 'あなたの練習参加を振り返る'}</p></div>
        {!signedIn && <section className="card account-banner"><p>参加登録や自分の記録を見るには、アカウントへのログインが必要です。</p><button className="primary" onClick={() => open('account')}>{account ? 'アカウントにログイン' : 'アカウント登録'}</button></section>}
        {page === 'TOP' && <>
          <div className="dashboard-grid">
            <Calendar {...{ month, selected, today, now, admin }} events={events} onToday={() => { setSelected(today); setMonth(asDate(today)) }} onMonth={amount => {
              const nextMonth = moveMonth(month, amount)
              setMonth(nextMonth)
              setSelected(dateKey(nextMonth).slice(0, 7) === today.slice(0, 7) ? today : dateKey(nextMonth))
            }} onSelect={date => { setSelected(date); if (asDate(date).getMonth() !== month.getMonth()) setMonth(asDate(date)) }} onDrop={copyEvent} onStar={event => rsvp(event)} onStarBlocked={reason => setToast(reason === 'past' ? '過去の参加履歴は変えられません' : '複数予定があるため詳細から登録してください')} onDoubleSelect={date => { setSelected(date); const entries = events.filter(item => item.date === date); const first = entries.find(item => item.kind === 'event') ?? entries[0]; if (first) showEvent(first); else if (admin) editEvent(newSchedule(date)) }}/>
            <ScheduleCard date={selected} self={self} signedIn={signedIn} entries={events.filter(item => item.date === selected)} onOpen={showEvent} onRsvp={rsvp}/>
          </div>
          <section className="card news"><div className="split wrap"><div><div className="section-kicker"><Megaphone size={15}/> NEWS</div><h2>お知らせ</h2></div>{admin && <button className="secondary" onClick={() => { setPost({ id: '', title: '', body: '', date: today, kind: 'manual' }); open('post') }}><Plus size={16}/>投稿する</button>}</div>
          {news.length ? <><div className="news-list">{(showAllNews ? news : news.slice(0, 10)).map(item => <button className="news-row" key={item.id} onClick={() => { setPost(item); open('news') }}><span className={'news-icon ' + item.kind}>{item.kind === 'practice' ? <CalendarDays size={19}/> : item.kind === 'gear' ? <Package size={19}/> : <Megaphone size={19}/>}</span><span><strong>{item.title}</strong><small>{item.date.replaceAll('-', '.')} · {item.kind === 'manual' ? '運営' : 'システム'}</small></span><ChevronRight size={18}/></button>)}</div>{news.length > 10 && <button className="news-more" onClick={() => setShowAllNews(value => !value)}>{showAllNews ? '最新10件に戻す' : `すべて見る（全${news.length}件）`}<ChevronDown size={17} className={showAllNews ? 'rotate-180' : ''}/></button>}</> : <p className="empty">お知らせはありません。</p>}</section>
        </>}
        {page === 'TODAY' && <Today event={practice} events={todayEvents} signedIn={signedIn} {...{ admin, now, session, self }} update={updateSession} selectEvent={setActivePractice} checkIn={checkIn} manualCheckIn={() => checkIn(true)} sitOut={toggleParticipation} checkOut={() => { updateSession({ ...session, people: session.people.filter(person => person.id !== self.id) }); setToast('チェックアウトしました') }} notify={setToast}/>}
        {currentPage === 'HISTORY' && signedIn && <History events={events} sessions={sessions} selfName={profile.name} today={today} now={now} demo={demoCommunity}/>}
        {currentPage === 'MANUAL' && <Manual items={manualItems} admin={admin} onChange={setManualItems} createId={uid}/>} 
      </>}
    </main>
    {community && <nav className="bottom-nav" aria-label="メインメニュー">{pages.filter(item => item.id !== 'MANUAL').map(({id, icon: Icon}) => <button key={id} onClick={() => navigate(id)} aria-current={currentPage === id ? 'page' : undefined}><span><Icon size={21}/></span><strong>{id}</strong></button>)}</nav>}
    {visibleOverlay && <Modal key={visibleOverlay} title={titleMap[visibleOverlay]} close={closeModal}>
      {visibleOverlay === 'menu' && <div className="menu-list">
        {([[UserRound,'プロフィール','profile'],[Package,'備品管理','gear'],[Star,'運営評価','rating'],[CircleHelp,'匿名問い合わせ','feedback']] as const).map(([Icon,label,id]) => <button key={id} onClick={() => open(!signedIn && id !== 'gear' ? 'account' : id)}><Icon size={19}/>{label}<ChevronRight size={16}/></button>)}
        <button onClick={() => navigate('MANUAL')}><OpenBook size={19}/>マニュアル<ChevronRight size={16}/></button>
        <p className="muted">コミュニティID <strong>{active?.id}</strong></p>
        {signedIn && <div className="menu-settings"><div className="section-kicker"><Settings2 size={16}/> 管理者設定</div>{admin ? <><p>現在、管理者として操作中です。</p><button className="secondary" onClick={() => { setCommunityNameDraft(community ?? ''); open('community-name') }}>コミュニティ名を変更</button>{adminMembers.length >= 2 ? <><button className="secondary" onClick={() => open('admin-password')}>管理者パスワードを変更</button><button className="text-button" onClick={relinquishAdmin}>管理者を終了</button></> : <p className="muted">管理者が1人のため、管理者を終了できません。先に別の管理者を追加してください。</p>}</> : <button className="secondary" onClick={() => open('admin-auth')}>管理者になる</button>}</div>}
        {demoCommunity && <div className="menu-settings"><div className="section-kicker"><Settings2 size={16}/> デモ設定</div><div className="section-kicker demo-date-label"><CalendarDays size={15}/> デモ日付</div><div className="segmented-control demo-date-switch"><button className={demoDateMode === 'practice' ? 'selected' : ''} onClick={() => setDemoDateMode('practice')}>練習あり</button><button className={demoDateMode === 'empty' ? 'selected' : ''} onClick={() => setDemoDateMode('empty')}>練習なし</button></div><small className="muted">{shortDate(demoToday)}（固定表示）</small><label className="check"><input type="checkbox" checked={demoClock} onChange={e => setDemoClock(e.target.checked)}/>チェックインのデモ時刻（19:10）</label></div>}
        {admin && pendingPinResetRequests.length > 0 && <div className="menu-settings pin-reset-request"><div className="section-kicker"><CircleHelp size={16}/> PIN再設定申請（{pendingPinResetRequests.length}件）</div>{pendingPinResetRequests.map(request => <div className="pin-reset-row" key={request.id}><div><strong>{request.userName}</strong><small className="muted">申請日 {request.requestedAt}</small></div><div className="row wrap"><button className="secondary" onClick={() => setPinResetRequests(items => items.map(item => item.id === request.id ? { ...item, status: 'approved', resolvedAt: today } : item))}>許可</button><button className="danger" onClick={() => setPinResetRequests(items => items.map(item => item.id === request.id ? { ...item, status: 'denied', resolvedAt: today } : item))}>却下</button></div></div>)}<p className="muted">本人確認後に許可してください。心当たりがなければ却下します。</p></div>}
        {signedIn ? <button onClick={() => { setAccountSession(false); navigate('TOP') }}><UserRound size={19}/>アカウントからログアウト</button> : <button onClick={() => open('account')}><UserRound size={19}/>{account ? 'アカウントにログイン' : 'アカウント登録'}</button>}
        <button onClick={() => leave(false)}><LogOut size={19}/>コミュニティからログアウト<ChevronRight size={16}/></button>
        <button className="danger" onClick={() => open('withdraw')}>退会</button>
      </div>}
      {visibleOverlay === 'admin-auth' && <form className="stack" onSubmit={authenticateAdmin}>
        <p>管理者用の機能を使うには、管理者パスワードが必要です。</p>
        {!adminConfigLoading && !adminConfig && adminMembers.length === 0 ? <div className="notice-box"><strong>初期パスワード</strong><code>{adminPassword}</code><small>最初の管理者が認証した後、安全な場所で共有してください。</small></div> : <p className="muted">管理者から共有されたパスワードを入力してください。</p>}
        <label>管理者パスワード<input required name="password" type="password" autoComplete="current-password"/></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary">管理者になる</button>
      </form>}
      {visibleOverlay === 'admin-password' && <form className="stack" onSubmit={changeAdminPassword}>
        <p>管理者が2人以上いる場合のみ変更できます。変更後のパスワードは他の管理者にも共有してください。</p>
        <label>新しいパスワード<input required name="password" type="password" minLength={8} maxLength={32}/></label>
        <label>確認用パスワード<input required name="confirm" type="password" minLength={8} maxLength={32}/></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary">変更する</button>
      </form>}
      {visibleOverlay === 'community-name' && <form className="stack" onSubmit={changeCommunityName}>
        <p className="muted">コミュニティは名前ではなく、固有のIDで区別されます。名前を変更してもコミュニティIDや参加者のデータは変わりません。</p>
        <label>コミュニティID<input value={active?.id ?? ''} readOnly /></label>
        <label>コミュニティ名<input required maxLength={48} value={communityNameDraft} onChange={event => setCommunityNameDraft(event.target.value)} /></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary">保存する</button>
      </form>}
      {visibleOverlay === 'community' && <CommunityPicker communities={communities} recent={recent} enter={(id, discovered) => enter(id, false, discovered)} create={create} findRemote={findRemoteCommunity} verifyPassword={verifyCommunityPassword}/>} 
      {visibleOverlay === 'switch-community' && <CommunityPicker communities={communities}
        recent={recent.filter(id => id !== active?.id && !!readStored<Account | null>(workspaceScope(id) + ':account', null))}
        enter={(id, discovered) => { setAccountSession(false); enter(id, true, discovered) }} findRemote={findRemoteCommunity} verifyPassword={verifyCommunityPassword} logout={() => leave(false)}/>}
      {visibleOverlay === 'account' && <form className="stack" onSubmit={accountSubmit}>
        <h3>{community}の{account ? 'アカウントにログイン' : 'アカウント登録'}</h3>
        {account ? <><p>{account.profile.name}<small className="muted account-email">メールアドレスはログイン・再設定専用です</small></p>{firebaseAuth && account.email && <label>メールアドレス<input name="email" required type="email" autoComplete="email" defaultValue={account.email}/></label>}</> : accountFlow === 'login' ? <label>メールアドレス<input name="email" required type="email" autoComplete="email" placeholder="登録したメールアドレス"/></label> : <ProfileFields includeEmail={!!firebaseAuth}/>} 
        <label>PIN（パスワード）<input name="pin" required type="password" inputMode="numeric" pattern={firebaseAuth && (!account || !!account.email) ? '[0-9]{6,8}' : '[0-9]{4,8}'} minLength={firebaseAuth && (!account || !!account.email) ? 6 : 4} maxLength={8} autoComplete={account || accountFlow === 'login' ? 'current-password' : 'new-password'}/></label>
        <p className="muted">{firebaseAuth && (!account || !!account.email) ? 'Firebase連携中は6〜8桁の数字です。新規登録・別端末からのログインにはメールアドレスが必要です。' : '4〜8桁の数字。コミュニティへの参加用パスワードとは別です。'}</p>
        {error && <p role="alert">{error}</p>}<button className="primary">{account || accountFlow === 'login' ? 'ログイン' : '登録してログイン'}</button>{account && <button type="button" className="secondary" onClick={() => open('reset')}>PINを忘れた場合</button>}
        {!account && firebaseAuth && <button type="button" className="secondary" onClick={() => { setAccountFlow(accountFlow === 'register' ? 'login' : 'register'); setError('') }}>{accountFlow === 'register' ? '既存アカウントでログイン' : '新しいアカウントを登録'}</button>}
      </form>}
      {visibleOverlay === 'reset' && account && <form className="stack" onSubmit={resetPin}>
        {(!currentPinReset || currentPinReset.status === 'denied' || currentPinReset.status === 'completed') && <><p>PINを忘れた場合は、まず運営へLINEで連絡してください。本人確認後、運営がこの画面から再設定を許可します。</p>{currentPinReset?.status === 'denied' && <p role="alert">前回の申請は却下されました。LINEで確認してから再申請してください。</p>}<button type="button" className="primary" onClick={requestPinReset}>LINEで運営に連絡した</button></>}
        {currentPinReset?.status === 'pending' && <><p>運営への申請（{currentPinReset.userName}・{currentPinReset.requestedAt}）を記録しました。LINEでの本人確認と運営の許可をお待ちください。</p><button type="button" className="secondary" onClick={() => open('account')}>アカウント画面へ戻る</button></>}
        {currentPinReset?.status === 'approved' && <><p>運営の許可が出ました。新しいPINを設定してください。</p><label>新しいPIN<input required name="newPin" type="password" inputMode="numeric" pattern={firebaseAuth ? '[0-9]{6,8}' : '[0-9]{4,8}'} minLength={firebaseAuth ? 6 : 4} maxLength={8}/></label><label>新しいPIN（確認）<input required name="confirmPin" type="password" inputMode="numeric" pattern={firebaseAuth ? '[0-9]{6,8}' : '[0-9]{4,8}'} minLength={firebaseAuth ? 6 : 4} maxLength={8}/></label>{error && <p role="alert">{error}</p>}<button className="primary">PINを変更する</button></>}
      </form>}
      {visibleOverlay === 'withdraw' && <div className="stack">
        <p>本当に退会しますか？アカウントは削除されます。一時的に抜ける場合はコミュニティからログアウトを選択してください。</p>
        {error && <p role="alert">{error}</p>}
        {account && !signedIn ? <button className="primary" onClick={() => open('account')}>アカウントにログイン</button> : <button className="danger" onClick={() => leave(true)}>退会する</button>}
        <button className="secondary" onClick={() => open('menu')}>キャンセル</button>
      </div>}
      {visibleOverlay === 'detail' && detail && <div className="stack">
        <span className="section-kicker">{shortDate(detail.date)}</span><h3>{detail.title}</h3>
        {detail.kind === 'memo' ? <p className="preline">{detail.note}</p> : <>
        <div className="event-meta"><span><Clock3/>{detail.start} – {detail.end}</span><span><MapPin/>{detail.place}</span></div><p>{detail.note || 'メモはありません。'}</p>
        <div className="participants"><h4>参加予定者 {participants.length}人（男：{men}　女：{participants.length - men}）</h4>
          {participants.length ? <ul className="participant-list" tabIndex={0} aria-label="参加予定者一覧">{participants.map(person => <li key={person.id}><span>{person.name}</span><small>{person.gender}</small></li>)}</ul> : <p className="muted">参加予定者はまだいません。</p>}
        </div>
        <button className={signedIn && detail.going ? 'secondary' : 'primary'} onClick={() => rsvp(detail)}>{!signedIn ? 'ログインして参加する' : detail.going ? '参加予定を取り消す' : '参加する'}</button></>}
        {admin && <div className="row wrap"><button className="secondary" onClick={() => editEvent(detail)}><Pencil size={16}/>編集</button><button className="secondary" onClick={() => copyEvent(detail.id)}><Copy size={16}/>コピー</button>{detail.kind === 'practice' && <button className="danger" onClick={() => deletePractice(detail)}>練習を削除</button>}</div>}
      </div>}
      {visibleOverlay === 'edit' && <form className="stack" onSubmit={saveEvent}>
        <div className="two-fields"><label>日付<input required type="date" value={draft.date} onChange={e => setDraft({ ...draft, date: e.target.value })}/></label><label>種別<select value={draft.kind} onChange={e => setDraft({ ...draft, kind: e.target.value as Schedule['kind'] })}><option value="practice">練習</option><option value="event">イベント</option><option value="memo">メモ</option></select></label></div>
        {draft.kind !== 'memo' && <><label>タイトル<input required value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })}/></label>
        <div className="two-fields"><label>開始時刻<input required type="time" value={draft.start} onChange={e => setDraft({ ...draft, start: e.target.value })}/></label><label>終了時刻<input required type="time" value={draft.end} onChange={e => setDraft({ ...draft, end: e.target.value })}/></label></div>
        <label>場所<input required value={draft.place} onChange={e => setDraft({ ...draft, place: e.target.value })}/></label></>}<label>メモ<textarea required={draft.kind === 'memo'} value={draft.note} onChange={e => setDraft({ ...draft, note: e.target.value })}/></label>{error && <p role="alert">{error}</p>}<button className="primary">予定を保存</button>
      </form>}
      {visibleOverlay === 'copy' && detail && <div className="stack"><p>「{detail.title}」のコピー先を選択してください。</p><Calendar month={copyMonth} selected="" today={today} now={now} admin={false} events={[]} copies={copies} onMonth={amount => setCopyMonth(moveMonth(copyMonth, amount))} onSelect={date => { if (date !== detail.date) setCopies(items => items.includes(date) ? items.filter(item => item !== date) : [...items, date]) }}/>{copies.length > 0 && <div className="row wrap">{[...copies].sort().map(date => <button key={date} className="secondary" onClick={() => setCopies(items => items.filter(item => item !== date))}>{shortDate(date)} <X size={14}/></button>)}</div>}<button className="primary" disabled={!copies.length} onClick={saveCopies}>{copies.length}日分コピーする</button></div>}
      {visibleOverlay === 'news' && <div className="stack"><span className="section-kicker">{post.date} · {post.kind === 'manual' ? '運営' : 'システム'}</span><h3>{post.title}</h3><p className="preline">{post.body}</p>{admin && post.kind === 'manual' && <div className="row"><button className="secondary" onClick={() => open('post')}>編集</button><button className="danger" onClick={() => { if (!window.confirm('本当にこの投稿を削除しますか？')) return; setNews(items => items.filter(item => item.id !== post.id)); open(); setToast('投稿を削除しました') }}>削除</button></div>}</div>}
      {visibleOverlay === 'post' && <form className="stack" onSubmit={e => { e.preventDefault(); if (!post.title.trim() || !post.body.trim()) return; setNews(items => post.id ? items.map(item => item.id === post.id ? post : item) : [{ ...post, id: uid() }, ...items]); setToast('お知らせを保存しました'); open() }}><label>タイトル<input required value={post.title} onChange={e => setPost({ ...post, title: e.target.value })}/></label><label>本文<textarea required value={post.body} onChange={e => setPost({ ...post, body: e.target.value })}/></label><button className="primary">保存する</button></form>}
      {visibleOverlay === 'profile' && <form className="stack" onSubmit={async e => {
        e.preventDefault()
        const data = new FormData(e.currentTarget)
        const name = String(data.get('name')).trim()
        if (!name) { setError('名前を入力してください。'); return }
        if (!account || !signedIn) return
        const nextProfile = readProfile(data)
        const duplicateLocal = Object.values(sessions).some(value => value.people.some(person => person.name.trim() === nextProfile.name && person.name.trim() !== profile.name))
        if (duplicateLocal) { setError('同じコミュニティに同じ名前のメンバーがいます。名字や（区別）を付けてください。'); return }
        const renamed = nextProfile.name !== profile.name && firebaseConfigured && active?.id && account.uid
        if (renamed && active?.id && account.uid) {
          const reserved = await reserveMemberName(active.id, account.uid, nextProfile.name)
          if (!reserved) { setError('同じコミュニティに同じ名前のメンバーがいます。名字や（区別）を付けてください。'); return }
        }
        if (firebaseAuth && account.uid && active?.id) {
          try { await saveMemberProfile(active.id, account.uid, nextProfile) }
          catch (caught) { setError(firebaseErrorCode(caught) === 'permission-denied' ? 'プロフィール保存がFirestoreのルールで拒否されました。Rulesを公開済みか確認してください。' : 'プロフィールの保存に失敗しました。'); return }
        }
        if (renamed && active?.id && account.uid) await releaseMemberName(active.id, account.uid, profile.name).catch(error => console.warn('[BasuDO] previous member name release skipped', error))
        setAccount({ ...account, profile: nextProfile })
        setGear(gear.map(item => item.holder === profile.name ? { ...item, holder: name } : item))
        setSessions(items => Object.fromEntries(Object.entries(items).map(([id, value]) => [id, { ...value, attendees: value.attendees?.map(attendee => attendee === profile.name ? name : attendee), people: value.people.map(person => person.id === 'me' ? { ...person, name } : person) }])))
        open(); setToast('プロフィールを保存しました')
      }}><ProfileFields profile={profile}/>{error && <p role="alert">{error}</p>}<button className="primary">保存する</button></form>}
      {visibleOverlay === 'gear' && <div className="stack">{admin && <form className="gear-add row wrap" onSubmit={addGear}><label>備品名<input required value={newGearName} onChange={e => setNewGearName(e.target.value)} placeholder="例：ボール（7号） A袋"/></label><button className="primary"><Plus size={16}/>追加</button></form>}<div className="gear-grid">{gear.length ? gear.map(item => <article className="gear-card" key={item.id}>
        <div className="split wrap"><h3><Package size={17}/>{item.name}</h3><span className={'kind ' + (item.status === '保管中' ? 'practice' : 'done')}>{item.status}</span></div>
        <div><strong>{item.holder || '所在不明'}</strong><p className="muted">更新 {shortDate(item.date)}</p></div>
        {signedIn && item.status === '確認待ち' && item.holder === profile.name ? <div className="stack"><p>今回も持ち帰りましたか？</p><div className="row wrap"><button className="primary" onClick={() => claim(item, profile.name)}>はい</button><button className="secondary" onClick={() => claim(item, '', '持ち主を募集中')}>いいえ</button></div></div> : <button className="secondary" onClick={() => claim(item, profile.name)}>私が持ち帰りました</button>}
        {admin && (gearEdit === item.id ? <form className="stack" onSubmit={e => { e.preventDefault(); if (gearName.trim()) claim(item, gearName.trim()) }}><label>新しい持ち主<input required value={gearName} onChange={e => setGearName(e.target.value)}/></label><div className="row"><button className="primary">保存</button><button type="button" className="secondary" onClick={() => setGearEdit('')}>取消</button></div><div><button type="button" className="text-button" onClick={() => claim(item, '', '持ち主を募集中')}>所在不明として周知</button></div></form> : <div className="row wrap"><button className="text-button" onClick={() => { setGearEdit(item.id); setGearName(item.holder) }}>持ち主を編集</button><button type="button" className="text-button danger-text" onClick={() => removeGear(item)}><Trash2 size={15}/>削除</button></div>)}
      </article>) : <p className="empty">登録された備品はありません。管理者が追加できます。</p>}</div></div>}
      {visibleOverlay === 'gear-reminder' && pendingGear && <div className="stack"><p>「{pendingGear.name}」は、今回の練習でも持ち帰りましたか？</p><div className="row wrap"><button className="primary" onClick={() => claim(pendingGear, profile.name)}>はい、持ち帰りました</button><button className="secondary" onClick={() => claim(pendingGear, '', '持ち主を募集中')}>いいえ</button></div></div>}
      {visibleOverlay === 'survey-reminder' && <div className="stack"><p>2か月に1回のアンケートです。{community}の運営について、星1〜5で回答してください。</p><button className="primary" onClick={() => open('rating')}>運営評価に回答する</button></div>}
      {visibleOverlay === 'rating' && <div className="stack">
        {answer ? <p role="status">ご回答ありがとうございました。この期間は回答済みです。</p> : <><p>運営についての評価 · 2か月に1回</p><div className="stars" role="group" aria-label="星評価">{[1,2,3,4,5].map(value => <button key={value} aria-label={'星 ' + value} aria-pressed={stars === value} onClick={() => setStars(value)}><Star size={27} fill={value <= stars ? 'currentColor' : 'none'}/></button>)}</div><button className="primary" disabled={!stars} onClick={() => { setRatings(items => [...items.filter(item => !(item.period === period && (item.respondentId === ratingRespondentId || item.respondentId === ratingLocalId))), { id: uid(), period, value: stars, year: profile.year, gender: profile.gender, date: today, respondentId: ratingRespondentId }]); setStars(0) }}>評価を送信</button></>}
        {admin && <section className="rating-admin"><div className="section-kicker"><Star size={16}/> 運営者向け集計</div><p className="muted">個人を特定できる情報は表示せず、回答数・平均・学年別・男女別のみ表示します。</p>{ratingPeriods.length ? ratingPeriods.map(ratingPeriod => { const responses = ratings.filter(item => item.period === ratingPeriod); const average = responses.length ? (responses.reduce((sum, item) => sum + item.value, 0) / responses.length).toFixed(2) : '—'; const group = (key: 'year' | 'gender') => [...new Set(responses.map(item => item[key]))].filter(Boolean).map(value => { const values = responses.filter(item => item[key] === value); return <span key={value}>{value} {values.length}人・平均 {(values.reduce((sum, item) => sum + item.value, 0) / values.length).toFixed(2)}</span> }); return <article className="rating-summary" key={ratingPeriod}><div className="split"><strong>{ratingPeriod}</strong><strong>{responses.length}件・平均 {average}</strong></div><div className="rating-groups"><div><small>学年別</small>{group('year')}</div><div><small>男女別</small>{group('gender')}</div></div></article> }) : <p className="empty">まだ評価回答がありません。</p>}</section>}

      </div>}
      {visibleOverlay === 'feedback' && <div className="stack">
        <p className="muted">問い合わせは匿名です。送信者の名前は運営者に表示されません。本文にも氏名や連絡先などの個人情報を書かないでください。</p>
        {admin ? (inquiries.length ? inquiries.map(item => <article className="team stack" key={item.id}><small className="muted">{item.date} · 匿名</small><p className="preline">{item.text}</p><button type="button" className="text-button danger-text" onClick={() => removeInquiry(item)}><Trash2 size={15}/>対応済みとして削除</button></article>) : <p className="empty">届いた問い合わせはありません。</p>) : <form className="stack" onSubmit={e => {
          e.preventDefault()
          if (!feedback.trim()) return
          setInquiries(items => [{ id: uid(), text: feedback.trim(), date: today }, ...items])
          setFeedback(''); open(); setToast('匿名で送信しました（デモ）')
        }}><label>運営への意見・問い合わせ<textarea required value={feedback} onChange={e => setFeedback(e.target.value)}/></label><button className="primary">匿名で送信する</button></form>}
      </div>}

    </Modal>}
    {toast && <div className="toast" role="status"><Zap size={17}/>{toast}</div>}
  </>
}

createRoot(document.getElementById('root')!).render(<AppErrorBoundary><App /></AppErrorBoundary>)
