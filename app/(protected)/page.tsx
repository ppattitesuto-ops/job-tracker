"use client";

import { signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { useState } from "react";
import Button from "@/components/Button";

export default function Home() {

  const [error, setError] = useState("");

  const handleSignOut = async () => {
    setError("");
    try {
      await signOut(auth);
    } catch {
      setError("ログアウトに失敗しました")
    }
  }

  return (
    <div>
      <h1>ホーム</h1>
      {/* 見出しは「ホーム」なので、本文で「ダッシュボード」と呼ぶと名前が2つになる。名前は使わずに、何が表示されるかを本文に書くことでどんなページになるのかもイメージしやすくした */}
      <p>ここには「直近の予定・選考状況のまとめ・振り返りの未対応の改善アクション」が表示されるようになります</p>
      {error && <div>{error}</div>}
      <Button variant="secondary" type="button" onClick={handleSignOut}>サインアウト</Button>
    </div>
  );
}
