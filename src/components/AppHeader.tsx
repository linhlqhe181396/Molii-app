"use client";

import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import BrandLogo from "./BrandLogo";

export interface TrailItem {
  label: string;
  /** Không có href thì đây là mục hiện tại, hiển thị dạng chữ thường */
  href?: string;
}

interface Props {
  /** Đường dẫn phân cấp. Mọi mục có href đều bấm được để quay lại. */
  trail: TrailItem[];
  username: string;
  roleLabel: string;
}

export default function AppHeader({ trail, username, roleLabel }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Bấm ra ngoài thì đóng menu
  useEffect(() => {
    if (!menuOpen) return;
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [menuOpen]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const homeHref = trail[0]?.href ?? "/";

  /**
   * Đang đứng sẵn ở trang đó rồi thì KHÔNG bọc thành liên kết nữa.
   *
   * Bấm một liên kết trỏ về đúng trang đang mở là thao tác vô nghĩa, mà lại
   * là nguyên nhân duy nhất khiến logo và chữ "home" ở ngay trang chủ dẫn
   * tới màn hình 404. Ở các trang khác thì mọi thứ vẫn bấm được như cũ.
   */
  const isHere = (href: string) => href === pathname;

  const brand = (
    <>
      <BrandLogo size={38} />
      <span className="text-[0.95rem] font-semibold tracking-tight">
        Chinese Practice
      </span>
    </>
  );

  return (
    <header className="cp-header sticky top-0 z-30 flex h-16 shrink-0 items-center gap-5 px-5 py-2.5">
      {isHere(homeHref) ? (
        <span className="flex shrink-0 items-center gap-2.5">{brand}</span>
      ) : (
        <Link href={homeHref} className="flex shrink-0 items-center gap-2.5">
          {brand}
        </Link>
      )}

      {/* Mỗi mục trong đường dẫn đều bấm được để quay lại — không có nó thì
          từ màn hình soạn giáo trình không có lối nào thoát ra ngoài. */}
      <nav className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
        {trail.map((item, i) => (
          <span key={i} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && (
              <span className="shrink-0 opacity-45" aria-hidden>
                /
              </span>
            )}
            {item.href && !isHere(item.href) ? (
              <Link
                href={item.href}
                className="truncate opacity-75 transition hover:opacity-100 hover:underline"
              >
                {item.label}
              </Link>
            ) : (
              <span className="truncate font-medium">{item.label}</span>
            )}
          </span>
        ))}
      </nav>

      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          className="cp-header-btn"
        >
          <span className="max-w-[140px] truncate font-medium">{username}</span>
          <span className="opacity-60">▾</span>
        </button>

        {menuOpen && (
          <div className="cp-card absolute right-0 top-full mt-1.5 w-48 overflow-hidden py-1 shadow-lg">
            <div className="px-3 py-2 text-xs text-[var(--cp-text-muted)]">
              {roleLabel}
            </div>
            <div className="h-px bg-[var(--cp-border)]" />
            <button
              type="button"
              onClick={handleLogout}
              className="w-full px-3 py-2 text-left text-sm text-[var(--cp-text)] hover:bg-[var(--cp-primary-soft)]"
            >
              Đăng xuất
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
