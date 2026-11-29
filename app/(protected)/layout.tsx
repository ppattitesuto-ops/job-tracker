"use client";

import Header from "@/components/Header";
import { useAuth } from "@/contexts/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { ReactNode } from "react";

// childrenの値を受け取ってそれにたいして型をつける
export default function ProtectedLayout({ children }: { children: ReactNode }) {

  const { user, loading } = useAuth()
  const router = useRouter();

  // ユーザー情報がない場合に自動でログインページに飛ぶように設計してあるため、ページではuserはnullになりえない。しかし、userは型として「user: User | null;」とFirebaseが定義している。→ここでページでuserがnullになることは設計上ないが定義された型はそのことを知らないため、ページでuseAuth()を使う際はnullの場合は早期リターンなどで弾く必要がある。
  // ローディングがfalse、ユーザー情報がない場合にloginページに遷移する処理
  useEffect(() => {
    if (!loading && user === null) {
      // router.replaceは今いる履歴の1件を置き換える→「戻る」で入れないページに戻れないようにする
      router.replace("/login");
    }
  }, [user, loading, router])

  // ローディングがtrueなら読み込み中に表示を切り替える
  if (loading) return <div>ログイン状態を確認しています</div>;
  // ユーザー情報がnullなら何も表示しない→loginページに飛ぶ
  if (!user) return null;
  // ローディングがfalseでユーザー情報があるならヘッダーと、protectedに包まれたページを表示する
  return (
    <>
      <Header/>
      {children}
    </>
  )
}
