import { useState } from 'react'
import { ChevronRight, Plus, Search, Users } from 'lucide-react'
import type { Person } from './model'

export type Community = { id: string; name: string; password?: string; passwordHash?: string; memberCount?: number }
export type Profile = { name: string; gender: Person['gender']; year: string; position: string }
export type Account = { profile: Profile; pin: string; email?: string; uid?: string }
export const demoId = '10000001'
// Only the first community is a local portfolio preset.  The larger
// "同好会" entry is bootstrapped into Firestore the first time its creator
// registers an account, so it behaves like a normal cloud community.
export const presetCommunityIds = new Set([demoId])
export const demoCommunities: Community[] = [
  { id: demoId, name: 'デモ', password: 'basudo', memberCount: 64 },
  { id: '10000002', name: '同好会', password: 'weekend', memberCount: 150 }
]
export const demoProfile: Profile = { name: '青木 晴', gender: '男', year: 'B2', position: 'ガード' }

export function newCommunityId(communities: Community[]) {
  const sample = new Uint32Array(1)
  // Reject the tail so every 8-digit number has the same probability.
  do {
    crypto.getRandomValues(sample)
    if (sample[0] >= 4_230_000_000) continue
    const candidate = String(10_000_000 + sample[0] % 90_000_000)
    if (!communities.some(item => item.id === candidate)) return candidate
  } while (true)
}

export function CommunityPicker({ communities, recent, enter, create, logout, findRemote, verifyPassword }: {
  communities: Community[]; recent: string[]; enter: (id: string, discovered?: Community) => void; create?: (name: string, password: string) => void; logout?: () => void
  findRemote?: (id: string) => Promise<Community | null>; verifyPassword?: (password: string, community: Community) => Promise<boolean>
}) {
  const [mode, setMode] = useState<'find' | 'enter' | 'create'>('find')
  const [query, setQuery] = useState('')
  const [target, setTarget] = useState<Community>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  function choose(item: Community) { setTarget(item); setError(''); setMode('enter') }
  function back() { setError(''); setMode('find') }
  const remembered = recent.flatMap(id => communities.filter(item => item.id === id))
  return <div className="stack">
    {mode === 'find' && <>
      {remembered.length > 0 && <section className="menu-list community-list"><h3>{logout ? 'アカウントのあるコミュニティ' : '参加したコミュニティ'}</h3>{remembered.map(item => <button key={item.id} onClick={() => choose(item)}><span className="community-item-name"><strong>{item.name}</strong><small className="community-id">ID {item.id}</small></span><span className="community-count"><Users size={15}/>{item.memberCount ?? 0}人</span><ChevronRight size={16}/></button>)}</section>}
      {logout ? <>
        {!remembered.length && <p className="muted">切り替え先のコミュニティはありません。</p>}
        <button className="secondary" onClick={logout}>コミュニティからログアウト</button>
      </> : <form className="stack" onSubmit={async event => {
        event.preventDefault()
        const id = query.trim()
        const found = communities.find(item => item.id === id)
        if (found) { choose(found); return }
        if (!findRemote) { setError('このIDのコミュニティが見つかりませんでした。'); return }
        setBusy(true)
        try {
          const remote = await findRemote(id)
          if (remote) { setTarget(remote); setError(''); setMode('enter') }
          else setError('このIDのコミュニティが見つかりませんでした。')
        } catch { setError('コミュニティを検索できませんでした。通信状態を確認してください。') }
        finally { setBusy(false) }
      }}>
        <label>コミュニティID<input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} placeholder="8桁の数字" value={query} onChange={event => { setQuery(event.target.value); setError('') }}/></label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}><Search size={17}/>{busy ? '検索中…' : 'IDで検索'}</button>
      </form>}
      {create && <button className="secondary" onClick={() => { setError(''); setMode('create') }}><Plus size={17}/>コミュニティを作成</button>}
    </>}
    {mode === 'enter' && target && <form className="stack" onSubmit={async event => {
      event.preventDefault()
      const password = String(new FormData(event.currentTarget).get('password') ?? '')
      const valid = verifyPassword ? await verifyPassword(password, target) : password === target.password
      if (!valid) { setError('パスワードが違います。'); return }
      enter(target.id, target)
    }}>
      <h3>{target.name}</h3><p className="muted">コミュニティID：{target.id}</p><label>パスワード<input required name="password" type="password" autoComplete="current-password"/></label>
      {error && <p role="alert">{error}</p>}<button className="primary">コミュニティに入る</button><button type="button" className="secondary" onClick={back}>戻る</button>
    </form>}
    {mode === 'create' && <form className="stack" onSubmit={event => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const name = String(data.get('communityName')).trim()
      const password = String(data.get('newPassword'))
      if (!name || !password.trim()) { setError('コミュニティ名とパスワードを入力してください。'); return }
      create?.(name, password)
    }}>
      <label>コミュニティ名<input required name="communityName" maxLength={48}/></label>
      <label>参加用パスワード<input required name="newPassword" type="password" autoComplete="new-password"/></label>
      {error && <p role="alert">{error}</p>}<button className="primary">作成する</button><button type="button" className="secondary" onClick={back}>戻る</button>
    </form>}
  </div>
}

export function ProfileFields({ profile, includeEmail = false }: { profile?: Profile; includeEmail?: boolean }) {
  const gender = profile?.gender === '男子' ? '男' : profile?.gender === '女子' ? '女' : profile?.gender
  const year = profile?.year === '1年' ? 'B1' : profile?.year === '2年' ? 'B2' : profile?.year === '3年' ? 'B3' : profile?.year === '4年' ? 'B4' : profile?.year === 'その他' ? 'その他（博士等）' : profile?.year
  return <>
    {includeEmail && <label>メールアドレス<input name="email" required type="email" autoComplete="email" placeholder="ログインと再設定に使います"/><small className="muted field-help">他のメンバーには表示されません。ログインとPIN再設定にのみ使用します。</small></label>}
    <label>名前<input name="name" required maxLength={48} defaultValue={profile?.name}/></label>
    <div className="two-fields"><label>性別<select name="gender" required defaultValue={gender ?? ''}><option value="" disabled>選択してください</option><option>男</option><option>女</option></select></label><label>学年<select name="year" required defaultValue={year ?? ''}><option value="" disabled>選択してください</option>{['B1','B2','B3','B4','M1','M2','その他（博士等）'].map(value => <option key={value}>{value}</option>)}</select></label></div>
    <label>ポジション<select name="position" required defaultValue={profile?.position ?? ''}><option value="" disabled>選択してください</option>{['ガード','フォワード','センター','その他'].map(position => <option key={position}>{position}</option>)}</select></label>
  </>
}

export function readProfile(data: FormData): Profile {
  return { name: String(data.get('name') ?? '').trim(), gender: data.get('gender') as Person['gender'], year: String(data.get('year')), position: String(data.get('position')) }
}
