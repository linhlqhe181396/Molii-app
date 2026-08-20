"use client";

import { useEffect, useState } from "react";
import PdfCanvas from "./PdfCanvas";
import { loadPdfDocument, type PdfDocumentProxy } from "./pdfjs";

export interface PageOwner {
  /** Đầu mục LỚN đang giữ trang này */
  rootId: number;
  rootTitle: string;
  /** Mọi đầu mục đang dùng trang này, kể cả đầu mục con và đầu mục nhỏ */
  entryIds: number[];
}

interface Props {
  pdfUrl: string;
  pageCount: number;
  /** Trang nào đang thuộc đầu mục lớn nào */
  owners: Record<number, PageOwner>;
  /**
   * Đầu mục LỚN chứa đầu mục đang chọn trang.
   *
   * So theo đầu mục lớn chứ không theo chính đầu mục đó, vì đầu mục con
   * được phép dùng chung trang với cha và với anh em cùng nhánh.
   */
  currentRootId: number;
  value: { from: number; to: number } | null;
  onChange: (range: { from: number; to: number } | null) => void;
}

const THUMB_WIDTH = 108;

/**
 * Lưới ảnh thu nhỏ để admin chọn khoảng trang cho một đầu mục.
 *
 * Cách dùng: bấm trang đầu, rồi bấm trang cuối. Toàn bộ khoảng ở giữa được
 * chọn. Bấm lần nữa để bắt đầu chọn lại từ đầu.
 *
 * Các trang đã thuộc đầu mục khác bị làm mờ và không bấm được. Ngăn ngay từ
 * giao diện vẫn tốt hơn để admin chọn xong rồi mới báo lỗi.
 */
export default function PageThumbnailPicker({
  pdfUrl,
  pageCount,
  owners,
  currentRootId,
  value,
  onChange,
}: Props) {
  const [doc, setDoc] = useState<PdfDocumentProxy | null>(null);
  const [anchor, setAnchor] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadPdfDocument(pdfUrl)
      .then((d) => !cancelled && setDoc(d))
      .catch((e) => console.error("[PageThumbnailPicker]", e));
    return () => {
      cancelled = true;
    };
  }, [pdfUrl]);

  function isTakenByOther(page: number): boolean {
    const owner = owners[page];
    return owner != null && owner.rootId !== currentRootId;
  }

  function handleClick(page: number) {
    if (isTakenByOther(page)) return;

    // Bấm lần đầu chọn luôn đúng một trang đó. Nhờ vậy đầu mục chỉ có một
    // trang thì bấm một cái là xong, không phải bấm hai lần vào cùng chỗ.
    // Bấm tiếp trang thứ hai sẽ nới khoảng ra tới trang đó.
    if (anchor === null) {
      setAnchor(page);
      onChange({ from: page, to: page });
      return;
    }

    const from = Math.min(anchor, page);
    const to = Math.max(anchor, page);

    // Nếu trong khoảng vừa quét có trang của đầu mục khác thì không cho chọn,
    // vì các trang của một đầu mục bắt buộc phải liền nhau.
    for (let p = from; p <= to; p++) {
      if (isTakenByOther(p)) {
        alert(
          `Không chọn được khoảng ${from}–${to} vì trang ${p} đã thuộc đầu mục "${owners[p].rootTitle}".\n\n` +
            "Các trang của một đầu mục phải liền nhau và không được lấn sang đầu mục lớn khác.",
        );
        setAnchor(null);
        onChange(null);
        return;
      }
    }

    setAnchor(null);
    onChange({ from, to });
  }

  const pages: number[] = [];
  for (let p = 1; p <= pageCount; p++) pages.push(p);

  return (
    <div>
      <div className="mb-3 flex items-center gap-3 text-sm">
        {value ? (
          <>
            <span className="font-medium">
              {value.from === value.to
                ? `Đã chọn trang ${value.from}`
                : `Đã chọn trang ${value.from}–${value.to}`}
              <span className="ml-1.5 font-normal text-[var(--cp-text-muted)]">
                ({value.to - value.from + 1} trang)
              </span>
            </span>
            {anchor !== null && (
              <span className="text-[var(--cp-text-muted)]">
                Bấm thêm một trang nữa để mở rộng khoảng, hoặc bấm Lưu luôn.
              </span>
            )}
            <button
              type="button"
              className="ml-auto shrink-0 text-[var(--cp-primary)] hover:underline"
              onClick={() => {
                onChange(null);
                setAnchor(null);
              }}
            >
              Chọn lại
            </button>
          </>
        ) : (
          <span className="text-[var(--cp-text-muted)]">
            Bấm một trang để chọn trang đó. Bấm thêm trang thứ hai để chọn cả
            khoảng ở giữa.
          </span>
        )}
      </div>

      {!doc ? (
        <div className="py-10 text-center text-sm text-[var(--cp-text-muted)]">
          Đang tải các trang…
        </div>
      ) : (
        <div className="cp-scroll grid max-h-[calc(100vh-320px)] grid-cols-[repeat(auto-fill,minmax(108px,1fr))] gap-3 overflow-y-auto pr-1">
          {pages.map((p) => {
            const taken = isTakenByOther(p);
            const inRange = value && p >= value.from && p <= value.to;
            const isAnchor = anchor === p;

            return (
              <button
                key={p}
                type="button"
                disabled={taken}
                onClick={() => handleClick(p)}
                title={
                  taken
                    ? `Trang ${p} — đã thuộc "${owners[p].rootTitle}"`
                    : `Trang ${p}`
                }
                className={[
                  "relative overflow-hidden rounded-lg border-2 bg-white transition",
                  taken
                    ? "cursor-not-allowed border-[var(--cp-border)] opacity-35"
                    : "cursor-pointer hover:border-[var(--cp-primary)]",
                  inRange || isAnchor
                    ? "border-[var(--cp-primary)] ring-2 ring-[var(--cp-primary-soft)]"
                    : "border-[var(--cp-border)]",
                ].join(" ")}
              >
                <PdfCanvas doc={doc} pageNumber={p} width={THUMB_WIDTH} />
                <span
                  className={[
                    "absolute bottom-0 left-0 right-0 py-0.5 text-center text-[11px] font-medium",
                    inRange
                      ? "bg-[var(--cp-primary)] text-white"
                      : "bg-black/55 text-white",
                  ].join(" ")}
                >
                  {p}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
