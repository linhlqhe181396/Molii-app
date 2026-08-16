"use client";

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import PdfCanvas from "./PdfCanvas";
import { loadPdfDocument, type PdfDocumentProxy } from "./pdfjs";

/** Một thứ được chèn vào giữa trang, cắt trang làm hai tại vị trí atPct. */
export interface SplitItem {
  key: string | number;
  /** Vị trí cắt, tính theo phần trăm chiều cao trang */
  atPct: number;
  node: React.ReactNode;
}

interface Props {
  pdfUrl: string;
  pageFrom: number;
  pageTo: number;
  /** Các ô bài tập kiểu "chèn" của một trang */
  splitsForPage?: (page: number) => SplitItem[];
  /**
   * Nội dung nằm đè lên một lát cắt của trang.
   * segFrom/segTo cho biết lát cắt này ứng với phần nào của trang gốc,
   * để bên gọi quy đổi vị trí phần trăm cho đúng.
   */
  renderSegmentOverlay?: (
    page: number,
    segFrom: number,
    segTo: number,
  ) => React.ReactNode;
  className?: string;
}

/**
 * Hiển thị các trang của MỘT đầu mục thành một dải cuộn dọc liên tục.
 *
 * Ô bài tập kiểu "chèn" thật sự CẮT ĐÔI trang tại đúng chỗ admin chọn: phần
 * trên của trang, rồi ô bài tập, rồi phần dưới của trang. Cách làm là vẽ
 * trang hai lần, mỗi lần chỉ cho thấy một lát.
 */
export default function PdfPageFlow({
  pdfUrl,
  pageFrom,
  pageTo,
  splitsForPage,
  renderSegmentOverlay,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDocumentProxy | null>(null);
  const [width, setWidth] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadError(null);

    loadPdfDocument(pdfUrl)
      .then((d) => {
        if (!cancelled) setDoc(d);
      })
      .catch((e) => {
        console.error("[PdfPageFlow] Không mở được file PDF:", e);
        if (!cancelled) {
          setLoadError(
            e instanceof Error ? e.message : "Không mở được file giáo trình.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pdfUrl]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => setWidth(el.clientWidth);
    update();

    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const pages: number[] = [];
  for (let p = pageFrom; p <= pageTo; p++) pages.push(p);

  return (
    <div ref={containerRef} className={className}>
      {loadError && (
        <div className="whitespace-pre-line rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-4 py-3 text-sm text-[var(--cp-danger)]">
          {loadError}
        </div>
      )}

      {!loadError && !doc && (
        <div className="flex h-64 items-center justify-center text-sm text-[var(--cp-text-muted)]">
          Đang mở giáo trình…
        </div>
      )}

      {doc && width > 0 && (
        <div className="cp-card overflow-hidden shadow-sm">
          {pages.map((p) => {
            const splits = (splitsForPage?.(p) ?? [])
              .slice()
              .sort((a, b) => a.atPct - b.atPct);

            const bounds = [0, ...splits.map((s) => s.atPct), 100];

            return (
              <div key={p} data-page={p}>
                {bounds.slice(0, -1).map((from, i) => {
                  const to = bounds[i + 1];
                  return (
                    <Fragment key={`${p}-${i}`}>
                      {to > from && (
                        <Segment
                          doc={doc}
                          page={p}
                          width={width}
                          segFrom={from}
                          segTo={to}
                        >
                          {renderSegmentOverlay?.(p, from, to)}
                        </Segment>
                      )}
                      {i < splits.length && splits[i].node}
                    </Fragment>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Một lát cắt của trang, kèm các ô bài tập đè lên nó.
 *
 * Lát cắt tự nới thêm khoảng trống phía dưới khi có ô bài tập thò ra ngoài
 * mép trang, để ô không bị cắt cụt cũng không đè lên trang kế tiếp.
 *
 * ĐIỂM MẤU CHỐT: các ô bài tập nằm trong một lớp riêng có chiều cao đúng
 * bằng chiều cao trang, KHÔNG tính phần khoảng trống nới thêm. Nếu để chúng
 * định vị theo chiều cao cả lát cắt thì sinh ra vòng lặp vô hạn: nới khoảng
 * trống làm lát cắt cao lên, ô bài tập định vị theo phần trăm nên tụt xuống
 * theo, lại thò ra ngoài, lại nới thêm — cứ thế không dừng.
 */
function Segment({
  doc,
  page,
  width,
  segFrom,
  segTo,
  children,
}: {
  doc: PdfDocumentProxy;
  page: number;
  width: number;
  segFrom: number;
  segTo: number;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [extraSpace, setExtraSpace] = useState(0);
  const extraRef = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    let frame = 0;

    function measure() {
      // Gộp nhiều lần gọi liên tiếp vào một lần đo, tránh đo lại hàng chục
      // lần mỗi giây trong lúc người dùng đang kéo ô bài tập.
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = el!.querySelector<HTMLElement>("[data-canvas-box]");
        const baseHeight = box?.offsetHeight ?? 0;
        if (!baseHeight) return;

        let lowest = 0;
        el!
          .querySelectorAll<HTMLElement>("[data-overlay-block]")
          .forEach((node) => {
            lowest = Math.max(lowest, node.offsetTop + node.offsetHeight);
          });

        const needed =
          lowest > baseHeight ? Math.ceil(lowest - baseHeight) + 24 : 0;

        // Bỏ qua chênh lệch vụn vặt để không rung liên tục
        if (Math.abs(needed - extraRef.current) > 2) {
          extraRef.current = needed;
          setExtraSpace(needed);
        }
      });
    }

    measure();

    const ro = new ResizeObserver(measure);
    ro.observe(el);

    const mo = new MutationObserver(measure);
    mo.observe(el, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style"],
    });

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      mo.disconnect();
    };
  }, []);

  return (
    <div
      ref={ref}
      className="relative bg-white"
      style={{ paddingBottom: extraSpace }}
      data-seg="1"
      data-seg-page={page}
      data-seg-from={segFrom}
      data-seg-to={segTo}
    >
      <PdfCanvas
        doc={doc}
        pageNumber={page}
        width={width}
        clipFromPct={segFrom}
        clipToPct={segTo}
      />

      {/* Lớp chứa ô bài tập — cao đúng bằng trang, không tính khoảng nới thêm */}
      <div
        className="absolute left-0 right-0 top-0"
        style={{ height: `calc(100% - ${extraSpace}px)` }}
      >
        {children}
      </div>
    </div>
  );
}
