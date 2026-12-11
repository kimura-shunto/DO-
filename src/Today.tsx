import { Fragment, useEffect, useRef, useState } from 'react'
import { Check, GripVertical, LogIn, Plus, Trash2, Users } from 'lucide-react'
import { DragPreview } from './DragPreview'
import { useSwipe } from './swipe'
import { addPerson, generateMatches, matchesMode, uid, type Schedule, type Person, type Session } from './model'

function teamsInMatch(label: string) {
  return [...label.matchAll(/(?:男子|女子|男女|チーム)\s*(\d+)/g)].map(match => match[0].trim())
}

type MatchPart = { prefix: 'チーム' | '男子' | '女子' | '男女'; number?: number }
type MatchGender = MatchPart['prefix']
function parseMatchPart(value: string, mode: Session['mode']): MatchPart {
  const match = value.trim().match(/^(チーム|男子|女子|男女)\s*(\d+)?$/)
  return { prefix: (match?.[1] as MatchPart['prefix']) ?? (mode === '男女別' ? '男女' : 'チーム'), number: match?.[2] ? Number(match[2]) : undefined }
}
function formatMatchPart(part: MatchPart) { return part.number ? part.prefix + ' ' + part.number : part.prefix }
function matchGender(value: string, mode: Session['mode']): MatchGender {
  return parseMatchPart(value.split(' vs ')[0] ?? value, mode).prefix
}
function changeMatchGender(value: string, mode: Session['mode'], prefix: MatchGender) {
  if (!value.trim()) return value
  return value.split(' vs ').map(part => part.trim() ? formatMatchPart({ ...parseMatchPart(part, mode), prefix }) : '').join(' vs ')
}
function genderTone(prefix: MatchGender) { return prefix === '男子' ? 'match-men' : prefix === '女子' ? 'match-women' : 'match-mixed' }
function genderSelectValue(prefix: MatchGender) { return prefix === 'チーム' ? '男女' : prefix }
function MatchCellEditor({ value, mode, onChange }: { value: string; mode: Session['mode']; onChange: (value: string) => void }) {
  const [genderMenu, setGenderMenu] = useState<number | null>(null)
  const longPress = useRef<number | undefined>(undefined)
  const values = value.includes(' vs ') ? value.split(' vs ') : [value]
  const parts = values.map(item => parseMatchPart(item, mode))
  useEffect(() => () => window.clearTimeout(longPress.current), [])
  const updatePart = (index: number, next: Partial<MatchPart>) => {
    const updated = parts.map((part, partIndex) => partIndex === index ? { ...part, ...next } : part)
    onChange(updated.map(formatMatchPart).join(' vs '))
  }
  const selectGender = (index: number, prefix: MatchPart['prefix']) => {
    updatePart(index, { prefix, number: parts[index].number })
    setGenderMenu(null)
  }
  const inputTone = (part: MatchPart) => part.prefix === '男子' ? 'match-men' : part.prefix === '女子' ? 'match-women' : 'match-mixed'
  return <div className="match-editor">{parts.map((part, index) => <span className="match-part" key={index}>
    <><input className={'match-number-input ' + inputTone(part)} aria-label="チーム番号（長押しで男女を変更）" type="number" min={1} max={99} value={part.number ?? ''} placeholder="番号" onChange={event => updatePart(index, { number: event.target.value ? Number.parseInt(event.target.value, 10) : undefined })} onPointerDown={() => { if (mode !== '男女別') return; window.clearTimeout(longPress.current); longPress.current = window.setTimeout(() => setGenderMenu(index), 520) }} onPointerUp={() => window.clearTimeout(longPress.current)} onPointerCancel={() => window.clearTimeout(longPress.current)} onContextMenu={event => { if (mode !== '男女別') return; event.preventDefault(); window.clearTimeout(longPress.current); setGenderMenu(index) }}/>{genderMenu === index && mode === '男女別' && <span className="match-gender-menu" role="menu"><button type="button" className="match-men" onPointerDown={event => event.stopPropagation()} onClick={() => selectGender(index, '男子')}>男子</button><button type="button" className="match-women" onPointerDown={event => event.stopPropagation()} onClick={() => selectGender(index, '女子')}>女子</button><button type="button" className="match-mixed" onPointerDown={event => event.stopPropagation()} onClick={() => selectGender(index, '男女')}>混合</button></span>}</>
    {index < parts.length - 1 && <b> vs </b>}
  </span>)}</div>
}

function matchTone(label: string) {
  if (label.includes('女子')) return 'match-women'
  if (label.includes('男子')) return 'match-men'
  return 'match-mixed'
}

function integerValue(value: string, fallback: number) {
  const parsed = Number.parseInt(value, 10)
  return Number.isFinite(parsed) ? Math.max(1, parsed) : fallback
}

/** Keep the member-facing board compact: category is communicated by colour. */
function displayMatchLabel(label: string) {
  return label
    .replace(/(?:男子|女子|男女|チーム)\s*(\d+)/g, '$1')
    .replace(/\s+vs\s+/g, ' vs ')
}

export function Today({ event, events, admin, signedIn, now, session, self, update, selectEvent, checkIn, manualCheckIn, checkOut, sitOut, notify }: {
  event?: Schedule; events: Schedule[]; admin: boolean; signedIn: boolean; now: string; session: Session; self: Omit<Person, 'team'>
  update: (next: Session) => void; selectEvent: (id: string) => void; checkIn: () => void; manualCheckIn: () => void; checkOut: () => void; sitOut: () => void; notify: (message: string) => void
}) {
  const [tab, setTab] = useState('チーム')
  const [genderView, setGenderView] = useState<'男' | '女'>('男')
  const [name, setName] = useState('')
  const [gender, setGender] = useState<Person['gender']>('男')
  const [target, setTarget] = useState<string>()
  const rosterSwipe = useRef<number | null>(null)
  const [dragging, setDragging] = useState<string>()
  const [dragPoint, setDragPoint] = useState<{ x: number; y: number }>()
  const [dropTeam, setDropTeam] = useState<number>()
  const touchDrag = useRef<{ x: number; y: number; id: string; lastX: number; lastY: number } | undefined>(undefined)
  useEffect(() => {
    if (!dragging || !touchDrag.current) return
    let frame = 0
    const scrollAtEdge = () => {
      const position = touchDrag.current
      if (!position) return
      const scrollBy = position.lastY < 100 ? -9 : position.lastY > window.innerHeight - 100 ? 9 : 0
      if (scrollBy) {
        window.scrollBy(0, scrollBy)
        setDropTeam(teamUnder(position.lastX, position.lastY))
      }
      frame = requestAnimationFrame(scrollAtEdge)
    }
    frame = requestAnimationFrame(scrollAtEdge)
    return () => cancelAnimationFrame(frame)
  }, [dragging])
  useEffect(() => { if (!admin && tab === '当日名簿') setTab('チーム') }, [admin, tab])
  useEffect(() => { if (session.mode === '男女別' && (self.gender === '女' || self.gender === '女子')) setGenderView('女') }, [session.mode, self.gender])
  const me = session.people.find(person => person.id === self.id)
  const eligible = session.people.filter(person => !person.sittingOut && matchesMode(session.mode, person.gender)).length
  const maleEligible = session.people.filter(person => !person.sittingOut && (person.gender === '男' || person.gender === '男子')).length
  const femaleEligible = session.people.filter(person => !person.sittingOut && (person.gender === '女' || person.gender === '女子')).length
  const autoTeams = (people: number) => Math.max(1, Math.ceil(Math.max(people, 1) / 8))
  const mixedTeamCount = session.teams || Math.max(2, autoTeams(eligible))
  const maleTeamCount = session.maleTeams ?? autoTeams(maleEligible)
  const femaleTeamCount = session.femaleTeams ?? autoTeams(femaleEligible)
  // 「表示する性別」と「チームを分けるか」は別の状態として扱う。
  // 女子が1チーム未満でも、表示スイッチと選択中の性別だけを編成対象にする。
  const genderMode = session.mode === '男女別'
  const splitGender = genderMode ? genderView : undefined
  // The gender switch controls the roster shown on screen.  The execution
  // button below only re-forms that selected group; the other group remains
  // untouched even when the match rules later combine them.
  const teamCount = genderMode ? (genderView === '男' ? maleTeamCount : femaleTeamCount) : mixedTeamCount
  const courtCount = session.courts ?? Math.max(1, Math.ceil(teamCount / 2))
  const visiblePeople = splitGender ? session.people.filter(person => person.gender === splitGender || person.gender === (splitGender === '男' ? '男子' : '女子')) : session.people
  const meInView = me && (!splitGender || me.gender === splitGender || me.gender === (splitGender === '男' ? '男子' : '女子')) ? me : undefined
  const open = !!event && now >= event.start && now <= event.end
  const tabs = admin ? ['チーム', '対戦表', '当日名簿'] : ['チーム', '対戦表']
  const slide = useSwipe(direction => {
    if (dragging || tab === '当日名簿') return
    if (direction > 0 && tab === 'チーム') setTab('対戦表')
    if (direction < 0 && tab === '対戦表') setTab('チーム')
  })
  function movePlayer(id: string, team: number) {
    if (!admin || team < 1 || team > teamCount) return
    update({ ...session, people: session.people.map(person => person.id === id && person.team ? { ...person, team } : person) })
  }
  function teamUnder(x: number, y: number) {
    return Number(document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-team]')?.dataset.team) || undefined
  }
  function endDrag() { touchDrag.current = undefined; setDragging(undefined); setDropTeam(undefined); setDragPoint(undefined) }
  function leaveRoster(person: Person) {
    if (!window.confirm(`${person.name}さんを当日名簿から削除しますか？`)) return
    update({ ...session, people: session.people.filter(item => item.id !== person.id) })
    setTarget(undefined)
    notify(person.name + 'さんを退席にしました')
  }
  const draggedPerson = session.people.find(person => person.id === dragging)
  return <>
    {dragPoint && draggedPerson && <DragPreview {...dragPoint}><GripVertical size={16}/><span>{draggedPerson.name}</span></DragPreview>}
    <section className="card today-banner">
      {events.length > 1 && <label>受付する練習<select value={event?.id} onChange={e => selectEvent(e.target.value)}>{events.map(item => <option key={item.id} value={item.id}>{item.title} {item.start}</option>)}</select></label>}
      <div className="row wrap"><span className="section-kicker"><Users size={16}/> {session.people.length}人 受付済</span>
        {event && (me ? <><span className="kind done"><Check size={15}/>{me.sittingOut ? '見学・練習に不参加' : 'チェックイン済み'}</span><button className="secondary" onClick={checkOut}>チェックアウト</button></> : <button className="primary" disabled={signedIn && !open} onClick={checkIn}><LogIn size={17}/>チェックイン</button>)}
        {event && me && <button className="secondary" onClick={sitOut}>{me.sittingOut ? '練習に参加する' : '見学などはこちら'}</button>}
      </div>
      {!event ? <p className="muted mt-3">今日の練習はありません。</p> : !open && !me && <p className="muted mt-3">チェックインは練習時間中に受け付けます。</p>}
    </section>
    {event && <section className="card today-content swipe-panel" {...slide}>
      <div className="tabs" aria-label="当日情報">{tabs.map(item => <button key={item} aria-pressed={item === tab} onClick={() => setTab(item)}>{item}</button>)}</div>
      {tab === 'チーム' && <>
        {meInView?.team ? <div className="my-team-banner"><Check size={19}/><div><span>あなたのチーム</span><strong>チーム {meInView.team}</strong></div></div> : null}
        {admin && <div className="team-controls">
          <div className="team-switch-row"><div className="segmented-control" aria-label="混合・別"><button type="button" className={session.mode === '男女混合' ? 'selected' : ''} onClick={() => update({ ...session, mode: '男女混合', teams: session.teams || Math.max(2, autoTeams(eligible)) })}>混合</button><button type="button" className={session.mode === '男女別' ? 'selected' : ''} onClick={() => update({ ...session, mode: '男女別', maleTeams: session.maleTeams ?? maleTeamCount, femaleTeams: session.femaleTeams ?? femaleTeamCount, teams: (session.maleTeams ?? maleTeamCount) + (session.femaleTeams ?? femaleTeamCount) })}>別</button></div>
          {session.mode === '男女別' && <div className="segmented-control" aria-label="男子・女子"><button type="button" className={genderView === '男' ? 'selected' : ''} onClick={() => setGenderView('男')}>男子</button><button type="button" className={genderView === '女' ? 'selected' : ''} onClick={() => setGenderView('女')}>女子</button></div>}</div>
          <div className="team-action-row"><label className="number-field team-count-field"><span>チーム数</span><input aria-label="チーム数" type="number" min={1} step={1} inputMode="numeric" value={teamCount} onChange={e => { const count = integerValue(e.target.value, teamCount); update(genderMode ? (genderView === '男' ? { ...session, maleTeams: count, teams: count + femaleTeamCount } : { ...session, femaleTeams: count, teams: maleTeamCount + count }) : { ...session, teams: count }) }}/></label>
          <label className="number-field court-count-field"><span>コート数</span><input aria-label="コート数" type="number" min={1} step={1} inputMode="numeric" value={courtCount} onChange={e => update({ ...session, courts: integerValue(e.target.value, courtCount) })}/></label>
          <button className="secondary team-execute" onClick={() => { const targetGender = genderMode ? genderView : undefined; const isTarget = (person: Person) => !targetGender || person.gender === targetGender || person.gender === (targetGender === '男' ? '男子' : '女子'); const targetPeople = session.people.filter(isTarget).map(person => ({ ...person, team: 0 })); const base = { ...session, people: session.people.filter(person => !isTarget(person)) }; update(targetPeople.reduce(addPerson, base)); notify(targetGender ? targetGender + '子チームを編成しました' : 'チームを編成しました') }}>実行</button></div>
        </div>}
        {genderMode && !admin && <div className="segmented-control team-gender-switch" aria-label="表示する性別"><button type="button" className={genderView === '男' ? 'selected' : ''} onClick={() => setGenderView('男')}>男子</button><button type="button" className={genderView === '女' ? 'selected' : ''} onClick={() => setGenderView('女')}>女子</button></div>}
        <div className="team-grid">{Array.from({ length: teamCount }, (_, index) => index + 1).sort((a,b) => Number(b === meInView?.team) - Number(a === meInView?.team)).map(team => {
          const people = visiblePeople.filter(person => person.team === team)
          return <article className={'team ' + (team === meInView?.team ? 'my-team ' : '') + (dragging && dropTeam === team ? 'drop-team' : '')} key={team} data-team={team}
            onDragOver={admin ? e => { e.preventDefault(); setDropTeam(team) } : undefined}
            onDrop={admin ? e => { e.preventDefault(); movePlayer(e.dataTransfer.getData('text/plain'), team); endDrag() } : undefined}>
            <h3>チーム {team} <small>{people.length}人{team === meInView?.team && ' · あなたのチーム'}</small></h3>
            {people.length ? people.map(person => <div className={'person ' + (dragging === person.id ? 'dragging-person' : '')} key={person.id}>
              <span>{admin && <span aria-hidden="true" className="drag-handle" draggable
                onDragStart={e => { e.dataTransfer.setData('text/plain', person.id); e.dataTransfer.effectAllowed = 'move'; const row = e.currentTarget.closest('.person'); if (row) e.dataTransfer.setDragImage(row, 18, 20); setDragging(person.id) }}
                onDragEnd={endDrag}
                onTouchStart={e => e.stopPropagation()} onTouchEnd={e => e.stopPropagation()}
                onPointerDown={e => { if (e.pointerType !== 'touch') return; e.currentTarget.setPointerCapture(e.pointerId); touchDrag.current = { x: e.clientX, y: e.clientY, id: person.id, lastX: e.clientX, lastY: e.clientY } }}
                onPointerMove={e => { const origin = touchDrag.current; if (!origin || (!dragging && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 10)) return; origin.lastX = e.clientX; origin.lastY = e.clientY; setDragging(origin.id); setDragPoint({ x: e.clientX, y: e.clientY }); setDropTeam(teamUnder(e.clientX, e.clientY)) }}
                onPointerUp={e => { const origin = touchDrag.current; if (origin && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) >= 10) { const destination = teamUnder(e.clientX, e.clientY); if (destination) movePlayer(person.id, destination) }; endDrag() }}
                onPointerCancel={endDrag}><GripVertical size={17}/></span>}{person.name}</span>
              {admin && <select aria-label={person.name + 'のチーム'} value={team} onChange={e => movePlayer(person.id, Number(e.target.value))}>{Array.from({length: teamCount}, (_, index) => <option key={index} value={index + 1}>チーム {index + 1}</option>)}</select>}
            </div>) : <p className="muted">メンバーなし</p>}
          </article>
        })}</div>
      </>}
      {tab === '対戦表' && <>
        {admin && <div className="row wrap form-inline"><button className="secondary" onClick={() => update({ ...session, draft: generateMatches(session) })}>自動生成</button><button className="primary" disabled={!session.draft.some(row => row.a.trim() || row.b.trim())} onClick={() => { update({ ...session, published: session.draft.filter(row => row.a.trim() || row.b.trim()) }); notify('対戦表を公開しました') }}>対戦表を公開</button></div>}
        {(admin ? session.draft : session.published).length ? <>
          <table className="matches"><thead><tr><th>試合</th><th>対戦</th></tr></thead><tbody>{(admin ? session.draft : session.published).map((row, index) => <tr key={index} className={row.done ? 'match-done' : undefined}><th><span className="match-done-toggle"><span>{index + 1}試合目</span>{admin && <input type="checkbox" aria-label={`${index + 1}試合目を完了`} checked={!!row.done} onChange={e => update({ ...session, draft: session.draft.map((item, i) => i === index ? { ...item, done: e.target.checked } : item), published: session.published.map((item, i) => i === index ? { ...item, done: e.target.checked } : item) })}/>}</span></th><td><div className="match-games">{(['a', 'b'] as const).map((court, courtIndex) => { const prefix = matchGender(row[court], session.mode); return <Fragment key={court}><div className={'match-game ' + matchTone(row[court])}>{admin && <select className={'match-gender-select ' + genderTone(prefix)} aria-label={`${index + 1}試合目 ${courtIndex + 1}コートの区分`} value={genderSelectValue(prefix)} onChange={event => update({ ...session, draft: session.draft.map((item, i) => i === index ? { ...item, [court]: changeMatchGender(item[court], session.mode, event.target.value as MatchGender) } : item) })}><option value="男子">男子</option><option value="女子">女子</option><option value="男女">混合</option></select>}{admin ? <MatchCellEditor value={row[court]} mode={session.mode} onChange={value => update({ ...session, draft: session.draft.map((item, i) => i === index ? { ...item, [court]: value } : item) })}/> : row[court] ? displayMatchLabel(row[court]) : '—'}</div>{courtIndex === 0 && row.b.trim() && <span className="match-divider" aria-hidden="true">/</span>}</Fragment>})}</div></td></tr>)}</tbody></table>
          {(() => { const counts = new Map<string, number>(); (admin ? session.draft : session.published).filter(row => row.done).forEach(row => [row.a, row.b].forEach(label => teamsInMatch(label).forEach(team => counts.set(team, (counts.get(team) ?? 0) + 1)))); return counts.size ? <div className="match-progress"><h3>進行状況</h3><p className="muted">完了した試合数</p><div className="progress-counts">{[...counts.entries()].map(([team, count]) => <span key={team}>{team} <strong>{count}試合</strong></span>)}</div></div> : null })()}
        </> : <p className="empty">対戦表はまだありません。</p>}
      </>}
      {admin && tab === '当日名簿' && <>
        <form className="row wrap form-inline" onSubmit={e => {
          e.preventDefault()
          if (!name.trim()) return
          if (name.trim() === self.name) manualCheckIn()
          else if (session.people.some(person => person.name === name.trim())) { notify('すでに受付済みです'); return }
          else update(addPerson(session, { id: uid(), name: name.trim(), gender }))
          setName('')
        }}>
          <label>氏名<input required value={name} onChange={e => setName(e.target.value)} placeholder="メンバーの名前"/></label>
          <label>区分<select value={gender} onChange={e => setGender(e.target.value as Person['gender'])}><option>男</option><option>女</option></select></label>
          <button className="primary"><Plus size={16}/>手動追加</button>
        </form>
        <p className="muted">名前を左にスワイプすると退席できます。</p>
        <p className="muted roster-note">「編成対象外」は、選択中の分け方（男子・女子）に含まれないため、チーム編成に入っていない状態です。</p>
        {session.people.map(person => <div className="person roster" key={person.id} onTouchStart={e => { rosterSwipe.current = e.touches[0].clientX }} onTouchEnd={e => { if (rosterSwipe.current !== null && rosterSwipe.current - e.changedTouches[0].clientX > 40) leaveRoster(person); rosterSwipe.current = null }}>
          <span>{person.name} <small>{person.team ? 'チーム ' + person.team : person.sittingOut ? '練習に不参加' : '編成対象外'}</small></span>
          {target === person.id ? <div className="row controls"><button className="secondary" onClick={() => setTarget(undefined)}>取消</button><button className="danger" onClick={() => leaveRoster(person)}>退席にする</button></div> : <button className="icon-button" aria-label={person.name + 'を退席にする'} onClick={() => setTarget(person.id)}><Trash2 size={17}/></button>}
        </div>)}
      </>}
    </section>}
  </>
}
