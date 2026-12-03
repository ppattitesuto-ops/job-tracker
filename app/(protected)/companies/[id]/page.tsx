"use client";

import Button from "@/components/Button";
import { useAuth } from "@/contexts/AuthContext";
import { cascadeDeleteCompany, getCompany, getCompanySchedules, updateCompanyStatus } from "@/lib/firestore";
import { isHttpUrl } from "@/lib/validation";
import { COMPANY_STATUSES } from "@/types/company";
import type { Company, CompanyStatus } from "@/types/company";
import type { Schedule } from "@/types/schedule";
import Link from "next/link";
// useParams(クライアントコンポーネントでしか使えない)は、今のURLの動的な部分を取るためのフック。返り値：{id: 123}などのオブジェクトになる。値の型：string | string[] | undefined
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export default function CompanyPage() {

  const [company, setCompany] = useState<Company | null>(null);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const { user } = useAuth();
  // paramsには今のURLのIDがオブジェクトとして入っている
  const params = useParams();
  // このファイルは[id]の中にあるから実行時にparams.idは必ずstringになる。だから、asでparams.idはstringと宣言している。[...slug]のルートから呼ばれることがない(string[]の経路)
  const paramsId = params.id as string;
  // 削除中かどうかを表す。
  const [deleting, setDeleting] = useState(false);
  // 削除済かどうかを表す。
  // deletingはFirestoreに削除を頼んで、返事を待っている間、hasDeletedは削除が成功して画面が切り替わるまでの間、二つはtrueになっている期間で表すものが違うから分けた。
  const [hasDeleted, setHasDeleted] = useState(false);
  // 削除が失敗した場合のエラー表示
  const [deleteError, setDeleteError] = useState("");
  // useRefが返すのは、currentというプロパティを１つだけ持つオブジェクト
  // <HTMLDialogElement>は型引数。この箱のcurrentには<dialog>要素が入ると宣言してる。「入る要素は何か」だけを伝える場所で、まだ入っていない状態(null)はuseRefの型定義で<HTMLDialogElement>を渡すと自動で付くように定義されている。
  // 最初の描画時点ではまだ要素が存在しないため初期値はnull
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setError("");
      try {
        const [companyData, schedulesData] =
          await Promise.all([getCompany(user.uid, paramsId), getCompanySchedules(user.uid, paramsId)]);
        setCompany(companyData);
        setSchedules(schedulesData);
      } catch {
        setError("データの取得に失敗しました");
      } finally {
        setLoading(false);
      }
    }
    load();
    // 企業と予定データの取得はuser,paramsIdの両方に依存している。結果として、同じルート内の遷移でもuseEffectが発火するようになった。
  }, [user, paramsId]);

  // eはイベントオブジェクトを表す。handleSelectが置かれたイベントを受け取る。→e.target.valueでe(イベント全体)target(イベントが起きた要素、今回は<select>)value(その要素の現在の値、optionで選ばれた値)
  // React.ChangeEventはReactが用意しているイベントの型(formならReact.SubmitEvent)
  // <HTMLSelectElement>はselect要素のchangeイベントだと示している。
  const handleSelect = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    if (!user || !company) return;
    // <HTMLSelectElement>によってvalueがstringの型になっている。COMPANY_STATUSESで値を回しているためここに来るのは必ずCompanyStatusになる。だから、asで明示的に示している
    // selectで選んだ値をこの関数の引数でイベントとして受け取ってそれをnewStatusに入れている
    const newStatus = e.target.value as CompanyStatus;
    setSubmitError("");
    setSubmitting(true);
    try {
      // Firestoreへの値の変更を送信する
      await updateCompanyStatus(user.uid, paramsId, newStatus);
      // Firestoreの値は変わったが、データを取ってきているわけではないので画面は変わらない。setCompanyでstatusの値を変える。
      setCompany({ ...company, status: newStatus });
    } catch {
      setSubmitError("選考ステータスの変更に失敗しました。");
    } finally {
      setSubmitting(false);
    }
  };

  // 削除中にEscキーが押されると、結果(削除の成功or失敗)を見せる先がなくなる。
  // 削除が成功して画面が切り替わるまでにEscキーが押されると、ダイアログが閉じて詳細ページの「削除」ボタンや「編集ページへ移動」のリンクを押すことが可能になってしまい、存在しない企業に対して削除を行なったり、編集しにいけてしまう。だから、cancelDialogの条件にhasDeletedをつけることでその間にEscキーでダイアログが閉じないようにしている。
  // Escで閉じるのは<dialog>の既定の動き。だからe.preventDefaultで止める。→しかし、止めているのは1回目のEscだけで2回目はブラウザの仕様で止められない。(ダイアログにユーザーが閉じ込められることを防ぐ役割がある)
  const cancelDialog = (e: React.SyntheticEvent<HTMLDialogElement>) => {
    if (deleting || hasDeleted) {
      e.preventDefault();
    }
  };

  const openDialog = () => {
    // currentがnullなら何もしない
    if (!dialogRef.current) return;
    // currentに入っている<dialog>要素のメソッドを呼ぶ
    dialogRef.current.showModal();
  };

  const closeDialog = () => {
    if (!dialogRef.current) return;
    dialogRef.current.close();
  };

  const handleDelete = async () => {
    if (!user) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await cascadeDeleteCompany(user.uid, paramsId);
      // 消した後に企業一覧へ遷移する→削除した企業の詳細ページを履歴に残さないreplaceを採用
      router.replace("/companies");
      // 成功したら画面を離れる前提なのでtrueからfalseに戻さない
      setHasDeleted(true);
    } catch {
      setDeleteError("企業データの削除に失敗しました");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) return <div>データを取得しています</div>;
  if (error) return <div>{error}</div>;
  if (!company) return (
    <div>
      {/* もう一度お試しくださいではなく、見つかりませんにした理由は、このIDが自分の配下に存在しないIDだと知らせるため。 */}
      <div>見つかりません</div>
      <Link href="/companies">一覧ページへ戻る</Link>
    </div>
  );

  // 求人URLで表示する文を条件分岐して、jobUrlContentに入れてreturnで表示する。
  // 変数を宣言する時点では中身が決められないからletで定義する。→constの場合は宣言と同時に値を入れる必要がある。
  let jobUrlContent;
  // URLが空文字の場合を条件分岐(trim()で空白を無くすことで、URLに空白が入力されていた場合にそのまま下の条件分岐をスルーして次に進むのを回避する。→その場合はisHttpUrlのnew URLの解析で弾かれて本来の原因とは違うエラーメッセージが出てしまう。)
  if (company.jobUrl.trim() === "") {
    jobUrlContent = <span>URLが登録されていません</span>;
  } else if (!isHttpUrl(company.jobUrl)) {
    jobUrlContent = <span>不正なURLです。編集ページでURLを入れ直してください</span>;
  } else {
    jobUrlContent = <a href={company.jobUrl} target="_blank" rel="noopener noreferrer">{company.jobUrl}</a>;
  }

  // 予定一覧の表示を出し分ける
  let schedulesContent;
  // 予定が一件もない場合
  // 予定の登録リンクはエンプティステートの時に出せば、そのまま予定を登録する流れにできる
  if (schedules.length === 0) {
    schedulesContent = (
      <div>
        <p>この企業の予定はまだありません</p>
        <Link href="/schedule/new">予定を登録する</Link>
      </div>
    );
    // 予定がある場合
    // ヘッダーの予定から予定ページへ飛んで、予定の登録リンクから登録画面に行けるため、ここでは登録リンクを出さない
  } else {
    schedulesContent = (
      <ul>
        {schedules.map((schedule) => {
          return (
            <li key={schedule.id}>
              {/* 企業名はページにすでにあるのでいらない */}
              <Link href={`/schedule/${schedule.id}`}>{schedule.date}・{schedule.startTime}〜{schedule.endTime}・{schedule.type}
              </Link>
            </li>
          );
        })}
      </ul>
    );
  }

  // 確認ダイアログで企業と一緒に削除する予定について文を出し分ける
  let dialogSchedulesContent;
  // すでに企業の予定はstateで取り出しているのでそこから件数を計算する
  if (schedules.length === 0) {
    dialogSchedulesContent = <p>この企業の予定はありません</p>;
  } else {
    dialogSchedulesContent = <p>予定{schedules.length}件も一緒に削除されます</p>;
  }

  return (
    <div>
      <h1>企業情報の詳細</h1>
      {/* 削除ボタンはdialogを開く処理と結びつける */}
      <Button variant="dangerOutline" type="button" onClick={openDialog}>削除</Button>
      {/* ref={dialogRef}と書くことでリアクトが要素(<dialog>)を箱(dialogRef.current)に入れてくれる */}
      <dialog ref={dialogRef} onCancel={cancelDialog}>
        <p>本当に{company.name}を削除しますか？この操作は取り消せません。</p>
        {dialogSchedulesContent}
        {/* buttonは既定のtypeがsubmitになる。だから何も指定しない=送信ボタンになってしまうため、今後<form>を導入した場合にページの際読み込みが入ってしまう。なのでbuttonはtypeを明示的に毎回示すようにする */}
        <Button variant="secondary" type="button" onClick={closeDialog} disabled={deleting || hasDeleted}>キャンセル</Button>
        <Button variant="danger" type="button" onClick={handleDelete} disabled={deleting || hasDeleted}>削除する</Button>
        {deleteError && <div>{deleteError}</div>}
      </dialog>
      <div>
        {/* JSXの属性に書けるのは「href="..."：文字列そのもの」と「href={...}:
        JavaScriptの式(ここからJSという宣言)」の２種類のみ。「"..."」の代わりにテンプレートリテラルでバッククウォートを使おうとしたが、その場合は「{}」が必要になる*/}
        <Link href={`/companies/${paramsId}/edit`}>編集ページへ移動</Link>
      </div>
      {/* 詳細ページなので各項目を説明リスト（項目名とその説明）で表す */}
      <dl>
        <dt>企業名</dt>
        <dd>{company.name}</dd>

        <dt>職種</dt>
        <dd>{company.position}</dd>

        <dt>応募日</dt>
        <dd>{company.appliedAt}</dd>

        <dt>
          <label htmlFor="status">選考ステータス</label>
        </dt>
        <dd>
          <select
            id="status"
            value={company.status}
            onChange={handleSelect}
            // selectにdisabledをつけることで選択肢をそもそも触れなくする
            disabled={submitting}
          >
            {COMPANY_STATUSES.map((companyStatus) => (
              <option
                key={companyStatus}
                value={companyStatus}
              >
                {companyStatus}
              </option>
            ))}
          </select>
          {/* 送信が失敗した場合にsetSubmitErrorを使ってselectの下にエラーを表示 */}
          {submitError && <div>{submitError}</div>}
        </dd>

        <dt>求人URL</dt>
        <dd>{jobUrlContent}</dd>

        <dt>メモ</dt>
        <dd>{company.memo}</dd>
      </dl>
      <h2>予定一覧</h2>
      <div>{schedulesContent}</div>
    </div>
  );
}
