// ⭐️ここはナビゲーションがあるヘッダー

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";

// ナビゲーションのリンク一つ一つに型をつける
type NavigationItem = {
  href: string;
  label: string;
  // 値まで指定して打ち間違えを防ぐ
  segment: "companies" | "schedule" | null;
}

// ナビゲーションのリンクで配列を作りそれぞれのオブジェクトで中身を型に沿って決める
const NAVIGATION_ITEMS: NavigationItem[] = [
  { href: "/", label: "ホーム", segment: null },
  { href: "/companies", label: "企業", segment: "companies" },
  { href: "/schedule", label: "予定", segment: "schedule" },
];

export default function Header() {
  const currentSegment = useSelectedLayoutSegment();

  return (
    // (protected)/layout.tsxから使う前提→useSelectedLayoutSegmentが、呼んだレイアウトの1つ下の区分を返すため、それを使って今いるページの比較ができるから
    <header>
      <nav>
        <ul>
          {NAVIGATION_ITEMS.map((item) => {
            const isCurrent = item.segment === currentSegment;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  // aria-currentで"page"ではなく"true"を選んだのは、trueがナビゲーションの中で今いる項目を伝えるのでどのページでも伝えることが正しくなるから
                  aria-current={isCurrent ? "true" : undefined}
                  className={isCurrent ? "font-bold bg-gray-200 underline" : ""}
                >
                  {item.label}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </header>
  )
}
