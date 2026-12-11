import { useState, type FormEvent } from 'react'
import { Plus, Trash2 } from 'lucide-react'

export type ManualItem = { id: string; title: string; body: string }

export const defaultManual: ManualItem[] = [
  { id: 'community', title: '1. コミュニティに参加する', body: '①運営から共有された8桁のコミュニティIDを入力します。②検索結果はコミュニティIDで確認します（コミュニティ名が同じでもIDが違えば別のコミュニティです）。③参加用パスワードを入力して入室します。一度入室したコミュニティは、ログアウトするまで次回起動時にも表示されます。複数のコミュニティに所属する場合は、上部のコミュニティ名を押して切り替えます。' },
  { id: 'account', title: '2. アカウントを登録・ログインする', body: 'コミュニティの情報を見るだけならログイン不要ですが、参加予定・チェックイン・参加履歴を見るにはコミュニティごとのアカウントが必要です。初回はメールアドレス（ログイン・再設定専用で他のメンバーには表示されません）、名前、性別（男・女）、学年（B1〜B4／M1／M2／その他（博士等））、ポジション、6〜8桁のPINを登録します。コミュニティからログアウトしてもアカウント情報は消えません。' },
  { id: 'pin', title: '3. PINを忘れた場合', body: 'アカウントのログイン画面で「PINを忘れた場合」を押し、表示された案内に従って運営へLINEで連絡してください。運営が本人確認後に許可すると、新しいPINを設定できます。コミュニティの参加用パスワードと個人アカウントのPINは別です。' },
  { id: 'admin', title: '4. 管理者になる・管理者を終了する', body: 'メニューバーの「管理者になる」を押し、管理者パスワードを入力します。初期パスワードは最初の認証画面に表示されます。管理者が2人以上いる場合のみ、管理者パスワードを変更できます。管理者設定の「コミュニティ名を変更」から表示名を変更できます。コミュニティを区別する8桁IDは変更されません。管理者が1人しかいない場合は、パスワード紛失を防ぐため管理者を終了できません。2人以上いる場合は「管理者を終了」から自分の管理者権限を外せます。HISTORYは管理者でも通常どおり利用でき、MANUALは全員が閲覧できます。' },
  { id: 'schedule', title: '5. 練習・イベント・メモを登録する', body: '管理者はTOPのカレンダーで日付をダブルタップ（PCはダブルクリック）します。種別を「練習」「イベント」「メモ」から選びます。練習はタイトル・開始終了時刻・場所、イベントは内容、メモは本文だけを入力します。保存するとNEWSに練習日程の追加通知が表示されます。' },
  { id: 'schedule-edit', title: '6. 予定を変更・コピー・削除する', body: '予定を開いて「編集」すると内容を変更できます。「コピー」では同じ予定を複数の日付へ複製できます。不要になった練習は予定の詳細から「練習を削除」で削除します。削除後は参加予定・チェックイン情報もその練習から取り除かれるため、実行前に日付を確認してください。' },
  { id: 'checkin', title: '7. チェックインの分岐', body: '通常は練習時間中にTODAYの「チェックイン」を押します。遅れて来た場合も練習時間中なら同じ操作で参加できます。スマホを忘れた場合は管理者が「当日名簿」から氏名と区分を手動追加します。けがや見学で練習に参加しない場合は、チェックイン後に「見学などはこちら」を押します。退席するときは自分の「チェックアウト」、管理者は当日名簿の名前を左スワイプします。' },
  { id: 'teams', title: '8. チーム編成を調整する', body: '管理者は「分け方」で「男女混合」または「男女別」を選びます。男女別では男子・女子の表示スイッチとチーム数を個別に設定し、片方だけ「実行」してももう片方のチームは更新されません。女子が1チーム以下の場合は対戦表のみ男女混合として扱います。管理者はメンバーをドラッグしてチームを移動できます。「編成対象外」は選択中の男女区分に入らず、チーム編成されていない状態です。' },
  { id: 'matches', title: '9. 対戦表と進行状況', body: '管理者が「自動生成」を押すと、未対戦の組み合わせを優先して対戦表を作ります。女子の3対3など、チーム数は先に手動で設定できます。対戦表は「チーム」などの文字部分を固定し、番号部分だけ変更できます。男女別では男子・女子・男女の区分も選択できます。試合が終わるごとに右端の「完了」をチェックすると、各チームの試合数が下に表示されます。' },
  { id: 'gear', title: '10. 備品を追加・削除・引き継ぐ', body: '備品管理は管理者が名称を追加・削除できます。ボールは号数や袋記号（A・B・C）まで名前に入れると区別しやすくなります。持ち帰った人は「私が持ち帰りました」を押し、次回も同じ人が持っていた場合は確認モーダルに回答します。所在が分からない場合は「所在不明として周知」でNEWSに通知します。' },
  { id: 'year', title: '11. 4月1日の学年更新', body: '4月1日になったらNEWSに学年更新のお知らせが表示されます。進級・進学などで変更が必要な人は、メニューのプロフィールからB1〜B4、M1、M2、その他（博士等）を自分で設定し直してください。' },
  { id: 'privacy', title: '12. 匿名問い合わせ・運営評価', body: '問い合わせは匿名で送信され、管理者は閲覧のみできます。本文に氏名・連絡先などを書かないでください。運営評価は2か月に1回、アプリ起動時に表示されます。回答後の結果は一般メンバーには表示されず、運営だけが回答数・平均・学年別・男女別の集計を確認できます。' }
]

export function Manual({ items, admin, onChange, createId }: { items: ManualItem[]; admin: boolean; onChange: (items: ManualItem[]) => void; createId: () => string }) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  function add(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() || !body.trim()) return
    onChange([...items, { id: createId(), title: title.trim(), body: body.trim() }])
    setTitle(''); setBody('')
  }
  return <section className="card manual"><h2>運営マニュアル</h2><p className="muted">このアプリの基本機能と、コミュニティごとの運営手順を確認できます。管理者は運営に合わせて項目を追加・削除できます。</p>{items.map(item => <details key={item.id} open={items[0]?.id === item.id}><summary>{item.title}</summary><p className="preline">{item.body}</p>{admin && <button className="text-button danger-text" onClick={() => { if (window.confirm('本当にこのマニュアル項目を削除しますか？')) onChange(items.filter(entry => entry.id !== item.id)) }}><Trash2 size={15}/>この項目を削除</button>}</details>)}{admin && <form className="manual-add stack" onSubmit={add}><h3><Plus size={17}/>マニュアルを追加</h3><label>見出し<input required value={title} onChange={event => setTitle(event.target.value)} placeholder="例：新入生の登録手順"/></label><label>説明<textarea required value={body} onChange={event => setBody(event.target.value)} placeholder="場面ごとの手順を詳しく入力"/></label><button className="primary"><Plus size={16}/>追加する</button></form>}</section>
}
