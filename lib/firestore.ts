// ⭐️ここは実際にfirestoreで扱うデータの処理を書くところ
// uidを引数として受け取るのはデータの住所を作るため。→users/{uid}/companies or schedules
// Firestoreに設定したルールでは、この住所とそれをしようとしている人が誰なのかを突き合わせている。※ログインした時にFirebaseが「この人のuidが〜です」という証明書(IDトークン)を発行してSDKが通信のたびにその証明書を自動で添えている。(googleの署名があるため書き換えられない)
// if request.auth != nullは、ログインしていない人は証明書が無いので request.auth が null になり断られるが、あえて書くことで「ログインしていない人は断る」というのを明示的に示している
import type { Company, CompanyInput, CompanyStatus } from "@/types/company";
import type { Schedule, ScheduleInput } from "@/types/schedule";
// collection():どこにデータがあるかを示す関数（複数を指定）→getDocsを使う
// doc():どこにデータがあるかを示す関数(一つを指定)→getDocを使う
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, updateDoc, where, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { sortDateAndStartTimeSchedules } from "@/lib/schedule";

// 引数の名前が uid、その型が string。「この関数は文字列を1つ受け取る」
// Promiseは今はないがあとで中身(今回の場合ならCompany[])が入る箱。<Company[]>で中身をCompanyに決めてる。<>は型に別の型を渡すための記法。Promiseは「何かを包む箱」なので中身の指定がいる。ここでは、型を決めることにより返し忘れ、返し間違いを防止
// →asyncは毎回Promiseという戻り値を返す、今までは戻り値がなかったから書かなかった。
export async function getCompanies(uid: string): Promise<Company[]> {
  // db:どのデータベースか、"users":コレクション、uid:ドキュメント(ログインしてる人の識別子、useAuth()から受け取ったuserから抜き出してる)、companies:コレクション
  const companiesRef = collection(db, "users", uid, "companies");
  // query():どこから(companiesRef)、取ってくる時の条件(orderBy()):今回なら応募日が降順になる順番でcompaniesRefから返ってくるデータを取ってくる
  const companiesQuery = query(companiesRef, orderBy("appliedAt", "desc"));
  // getDocsは実際にデータを取ってくる命令
  const snapshot = await getDocs(companiesQuery);
  // FirebaseではsnapshotでとってきたドキュメントはIDと中身が別々になっている。だから、IDを取り出すには(doc.id→プロパティ - そこに決まった値がある)、中身を取り出すには関数を呼ぶ(doc.data()→メソッド - 呼ぶと処理が走り毎回新しいオブジェクトが作られる→IDと違いFirestoreの内部形式をオブジェクトに組み立て直す必要がある)必要がある
  // 下ではmapでこのIDと中身を合体させて一つのオブジェクトにして、そのまとまりを配列で返す→それをPromise<Company[]>で設定した戻り値の中に入れる、
  // docs:snapshotが持つプロパティでFirebaseが決めてる、doc:自分で決めた変数名
  // snapshot.docs:　ドキュメントの配列を表す(一つ一つの企業のデータ(オブジェクト)とIDを持った入れ物を配列で持っているということ)
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    // ...のスプレッド構文でdoc.data()を展開。
    // as:後ろのCompanyからIDを除いた型で前のデータを扱えという宣言。検査をするわけじゃない
    ...(doc.data() as CompanyInput),
  }));
}

// 引数にユーザーの識別子とIDがまだない状態のデータが使われる。→IDは中身ではなく、置き場所
export async function addCompany(uid: string, data: CompanyInput):
// voidは値を返さない関数ということを示す、つまりこの関数には返り値がないよと宣言。
Promise<void> {
  const companiesRef = collection(db, "users", uid, "companies");
  // queryもorderByもいらない。なぜなら、データを置きにいくだけだから。
  // addDocは新しいドキュメントの参照を返す。つまり、データを保存しにいく際に自動で決められるドキュメントのIDを関数の返り値として返すということ。しかし、設計上データの登録後は一覧ページに飛ぶため、それがいらない。使わないため上のPromise<void>でこの関数は何も返さないと明示的に示した。
  await addDoc(companiesRef, data);
}

export async function getCompany(uid: string, id: string): Promise<Company | null> {
  // companyRefでIDからなるドキュメントを指定する
  const companyRef = doc(db, "users", uid, "companies", id);
  // getDocでIDによって指定されたドキュメントからIDと企業データのオブジェクトが入れ物に入ったものを探しに行く。それがsnapshotに入る。
  // もし、自分の階層に存在しないID(URLに他人のIDを入れたとしても見に行くのは自分のuidの配下だからそもそも他人のIDも存在しないIDの中に入る)だった場合にはIDだけが入った入れ物を返す。下でexists()で文書(IDに対応したデータ)があるかを判定。
  const snapshot = await getDoc(companyRef);
  // exists()が返すのは真偽値
  // IDに対応した文書があるかを判定し、無ければ早期リターン
  if (!snapshot.exists()) return null;
  // IDとデータが別々で入れ物(snapshot)に入っているため合わせて返り値にする
  return {
    id: snapshot.id,
    ...(snapshot.data() as CompanyInput),
  };
}

// 詳細ページで選考ステータスを更新する関数
export async function updateCompanyStatus(uid: string, id: string, status: CompanyStatus): Promise<void> {
  const companyRef = doc(db, "users", uid, "companies", id);
  // 更新関数は一部だけのデータを差し替えるupdateDocにする。setDcだと丸ごとデータを差し替えてしまう可能性があるし、setDoc(merge付き)は、文書が存在しないときに文書を勝手に作ってしまう。updateDocは文書がない場合にはエラーを出す。→この二つの関数からupdateDocを選んだことで「存在するものを作り変える」という意図が関数の選択に表れてる。
  // updateDocでは第二引数にどのフィールドのどの値を更新するかの指定が必要
  // {status}は省略記法でキー名と変数名が同じ場合は1回で済む。(本来なら{status: status})
  await updateDoc(companyRef, { status });
}

// 編集ページで企業データを更新する関数
export async function updateCompany(uid: string, id: string, data: CompanyInput): Promise<void> {
  const companyRef = doc(db, "users", uid, "companies", id);
  await updateDoc(companyRef, data);
}

// 企業を連鎖削除する関数→今は企業と予定だけ(フェーズ４で振り返りも一緒に削除する)
export async function cascadeDeleteCompany(uid: string, companyId: string): Promise<void> {
  const companySchedules = await getCompanySchedules(uid, companyId);
  // writeBatchは空の書き込みの塊を一つ返す（かごを用意する）→読んだ値によらず、決まった書き込みをまとめて行うために使う
  // 書き込みの上限は500件まで、企業で１件使うので残りは499件
  // dbはどのデータベースに送るためのかごかを決める（このアプリが使うFirestore）
  const batch = writeBatch(db);
  // 企業のデータを削除する際の参照を示す
  const companyRef = doc(db, "users", uid, "companies", companyId);
  // batch.delete(消す場所)で削除を指示（予約をかごに入れる）
  batch.delete(companyRef);
  // 予定一つ一つに対して、参照と削除（予約をかごに入れる）を指示
  companySchedules.forEach((schedule) => {
    const scheduleRef = doc(db, "users", uid, "schedules", schedule.id);
    batch.delete(scheduleRef);
  });
  // commit()でかごに入った予約を実行（かごの中身を1回で送る。）→全部消えるか、一つも消えないか。中途半端には終わらない
  // 探してから消すまでの間に足された予定は、消えずに残る。そのときは予定の詳細で「企業が見つかりません」と出して個別に消せる
  await batch.commit();
}

// ⭐︎⭐︎ここから予定
// 予定を保存する関数
// フォームの形を知っているのはフォームと変換の関数だけ、lib/firestore.ts は保存する形のデータをFirestoreに出し入れするだけ、と分けておけば後でフォームを作り替えてもlib/firestore.ts は変えなくて済む。
// 企業では保存が成功した後に一覧ページに遷移するため返り値はPromise<void>でよかったが、予定は保存が成功した後に詳細ページ（/schedule/[id]）に遷移するのでidがいる。そのため、addDocから参照を受け取り、そこから ID を取り出して返す。返り値の型は文字列。
export async function addSchedule(uid: string, data: ScheduleInput): Promise<string> {
  const schedulesRef = collection(db, "users", uid, "schedules");
  // addDocは返り値として新しいドキュメントの参照(その中にidがある)を返す
  // それを変数で受け取り、下でidを取り出しreturnしている
  const scheduleDocumentRef = await addDoc(schedulesRef, data);
  return scheduleDocumentRef.id;
}

// 予定を取得する関数
export async function getSchedule(uid: string, id: string): Promise<Schedule | null> {
  const scheduleRef = doc(db, "users", uid, "schedules", id);
  const snapshot = await getDoc(scheduleRef);
  if (!snapshot.exists()) return null;
  return {
    // キー id に、ドキュメントの名前を入れる
    id: snapshot.id,
    // ドキュメントの中身(data)を、同じオブジェクトに展開する
    // as ScheduleInputはdataの中身をScheduleInputとして扱えと宣言してる
    ...(snapshot.data() as ScheduleInput),
  };
}

// 予定を更新する関数
export async function updateSchedule(uid: string, id: string, data: ScheduleInput): Promise<void> {
  const scheduleRef = doc(db, "users", uid, "schedules", id);
  // updateDocを選んだ理由は存在しない予定を更新しようとした場合にエラーを出してそれに気づけるから。setDocはそのまま新しい文書を作ってしまうので気付けない
  await updateDoc(scheduleRef, data);
}

// 予定を削除する関数
// 予定を削除すると、scheduleIdでこの予定を指す振り返り（フェーズ4）が孤立する。扱いはフェーズ4で決める
export async function deleteSchedule(uid: string, id: string): Promise<void> {
  const scheduleRef = doc(db, "users", uid, "schedules", id);
  await deleteDoc(scheduleRef);
}

// 予定の一覧を取得する関数
export async function getSchedules(uid: string): Promise<Schedule[]> {
  // どの場所からデータを取得するか指定
  const schedulesRef = collection(db, "users", uid, "schedules");
  // 実際に予定を取得する
  const snapshot = await getDocs(schedulesRef);
  // Firebaseから取得したドキュメントはIDとDATAが別々になっているため、mapで一つのオブジェクトにする
  // docsはFirebaseが決めたプロパティ
  const schedules = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as ScheduleInput),
  }));
  // getCompanySchedulesと同じように関数の中で並べ替えを行う
  // 日付と開始時刻の古い順にする。カレンダーや一覧では、時間の流れと同じ向きに並んだ方が読みやすいから
  return sortDateAndStartTimeSchedules(schedules);
}

// 企業の予定一覧を取得する関数
export async function getCompanySchedules(uid: string, companyId: string): Promise<Schedule[]> {
  const schedulesRef = collection(db, "users", uid, "schedules");
  // whereで予定のcompanyIdが、受け取った企業のIDと一致するものだけを取ってくる
  // orderByはwhereと一緒に使うと索引を別で作る必要があるため、取得した後のJavaScriptで並べる
  const schedulesQuery = query(schedulesRef, where("companyId", "==", companyId));
  const snapshot = await getDocs(schedulesQuery);
  const companySchedules = snapshot.docs.map((doc) => ({
    id: doc.id,
    ...(doc.data() as ScheduleInput),
  }));
  // 日付と開始時刻の順に並べた予定を返す
  return sortDateAndStartTimeSchedules(companySchedules);
}
