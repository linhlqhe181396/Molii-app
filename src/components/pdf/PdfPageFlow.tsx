"use client";

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import PdfCanvas from "./PdfCanvas";
import { type CutRange, visibleBands } from "./cutRanges";
import { loadPdfDocument, type PdfDocumentProxy } from "./pdfjs";

/** Một thứ được chèn vào giữa trang, cắt trang làm hai tại vị trí atPct. */
export interface SplitItem {
  key: string | number;
  /** Vị trí cắt, tính theo phần trăm chiều cao trang */
  atPct: number;
  node: React.ReactNode;
}

export type { CutRange };

interface Props {
  pdfUrl: string;
  pageFrom: number;
  pageTo: number;
  /** Các ô bài tập kiểu "chèn" của một trang */
  splitsForPage?: (page: number) => SplitItem[];
  /**
   * Những dải đã bị cắt bỏ khỏi một trang.
   *
   * Phần bị cắt không được vẽ, nên phần trên và phần dưới của trang tự dính
   * liền vào nhau. File PDF gốc không hề bị sửa.
   */
  cutsForPage?: (page: number) => CutRange[];
  /**
   * Nội dung nằm đè lên một lát cắt của trang.
   * segFrom/segTo cho biết lát cắt này ứng với phần nào của trang gốc,
   * để bên gọi quy đổi vị trí phần trăm cho đúng.
   */
  /**
   * Nội dung nằm đè lên một lát cắt của trang.
   *
   * isLastOfPage cho biết đây có phải lát cuối cùng của trang hay không.
   * Bên gọi cần nó để nhận nốt những ô bài tập nằm sát đáy: sau khi cắt,
   * lát cuối có thể kết thúc ở 80% chứ không phải 100%, nên không thể tự
   * suy ra bằng cách so với 100.
   */
  renderSegmentOverlay?: (
    page: number,
    segFrom: number,
    segTo: number,
    isLastOfPage: boolean,
  ) => React.ReactNode;
  className?: string;
}

/**
 * Bề rộng chuẩn của một trang giáo trình, tính bằng điểm ảnh.
 *
 * VÌ SAO PHẢI CỐ ĐỊNH: ô bài tập đặt bề rộng theo PHẦN TRĂM của trang. Trang
 * rộng bao nhiêu thì ô rộng bấy nhiêu, và lưới thẻ bên trong ô lại xuống
 * dòng theo số điểm ảnh thật. Cột giữa của màn hình soạn rộng hơn cột giữa
 * của màn hình học vài trăm điểm ảnh, thế là cùng một ô bài tập mà admin
 * thấy 4 thẻ một hàng còn học viên thấy 3.
 *
 * Chốt ở đây, ngay trong bộ vẽ trang, thay vì để từng màn hình tự đặt: chỉ
 * cần một màn hình quên là lại lệch, mà lệch kiểu này rất khó nhận ra.
 */
const PAGE_WIDTH_PX = 860;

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
  cutsForPage,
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
    <div
      ref={containerRef}
      className={["mx-auto w-full", className ?? ""].join(" ")}
      style={{ maxWidth: PAGE_WIDTH_PX }}
    >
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

            // Phần còn lại của trang sau khi trừ đi những dải đã cắt
            const bands = visibleBands(cutsForPage?.(p) ?? []);

            // Dựng danh sách phần tử trước, vẽ sau. Cần biết cái đứng NGAY
            // SAU mỗi lát là gì mới quyết định được lát đó có phải nới thêm
            // khoảng trống hay không.
            type Item =
              | { kind: "seg"; from: number; to: number }
              | { kind: "split"; split: SplitItem };

            const items: Item[] = [];
            let splitIndex = 0;

            for (const band of bands) {
              // Lưới an toàn: ô bài tập rơi đúng vào vùng đã cắt thì vẽ ngay
              // trước dải kế tiếp. Bình thường không xảy ra vì cắt tới đâu
              // xóa ô bài tập tới đó, nhưng dữ liệu cũ vẫn có thể còn sót —
              // và một ô bài tập lặng lẽ biến mất thì tệ hơn nhiều.
              while (
                splitIndex < splits.length &&
                splits[splitIndex].atPct <= band.from
              ) {
                items.push({ kind: "split", split: splits[splitIndex] });
                splitIndex++;
              }

              let cursor = band.from;

              while (
                splitIndex < splits.length &&
                splits[splitIndex].atPct < band.to
              ) {
                const at = splits[splitIndex].atPct;
                if (at > cursor) items.push({ kind: "seg", from: cursor, to: at });
                items.push({ kind: "split", split: splits[splitIndex] });
                cursor = at;
                splitIndex++;
              }

              if (band.to > cursor) {
                items.push({ kind: "seg", from: cursor, to: band.to });
              }
            }

            // Những ô bài tập nằm sau dải cuối cùng
            while (splitIndex < splits.length) {
              items.push({ kind: "split", split: splits[splitIndex] });
              splitIndex++;
            }

            const lastSegIndex = items.reduce(
              (acc, it, i) => (it.kind === "seg" ? i : acc),
              -1,
            );

            return (
              <div key={p} data-page={p}>
                {items.map((item, i) => {
                  if (item.kind === "split") {
                    return (
                      <Fragment key={`s${item.split.key}`}>
                        {item.split.node}
                      </Fragment>
                    );
                  }

                  const next = items[i + 1];

                  // Lát tiếp theo VẪN LÀ trang này, tức là ta đang đứng ngay
                  // đường ghép của một vết cắt. Cắt xong thì hai phần dính
                  // liền thành một trang, nên ô bài tập được phép trùm qua
                  // đường ghép — đúng nghĩa "đè". Nới thêm khoảng trống ở đây
                  // là sai: nó xé đôi trang ra lần nữa bằng một mảng trắng.
                  //
                  // Ngược lại, nếu phía dưới là một ô bài tập chèn hoặc là
                  // hết trang thì phải nới, không thì ô sẽ che mất chúng.
                  const growToFit = !(next && next.kind === "seg");

                  return (
                    <Segment
                      key={`${p}-${item.from}-${item.to}`}
                      doc={doc}
                      page={p}
                      width={width}
                      segFrom={item.from}
                      segTo={item.to}
                      growToFit={growToFit}
                      // Lát nào đứng trước thì vẽ đè lên lát sau, để phần ô
                      // bài tập thò qua đường ghép không bị trang phía dưới
                      // che mất.
                      stackOrder={items.length - i}
                    >
                      {renderSegmentOverlay?.(
                        p,
                        item.from,
                        item.to,
                        i === lastSegIndex,
                      )}
                    </Segment>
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
  growToFit = true,
  stackOrder = 1,
  children,
}: {
  doc: PdfDocumentProxy;
  page: number;
  width: number;
  segFrom: number;
  segTo: number;
  /**
   * Có nới thêm khoảng trống phía dưới khi ô bài tập thò ra ngoài không.
   *
   * Tắt ở những lát nằm ngay trên đường ghép của một vết cắt: chỗ đó phần
   * còn lại của chính trang này đang nối liền vào, ô bài tập trùm qua là
   * đúng ý đồ, nới thêm mới là sai.
   */
  growToFit?: boolean;
  /** Số càng lớn càng vẽ đè lên trên các lát phía dưới */
  stackOrder?: number;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [extraSpace, setExtraSpace] = useState(0);
  const extraRef = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!growToFit) {
      // Không đo đạc gì cả, và trả khoảng trống về 0 nếu trước đó có nới.
      if (extraRef.current !== 0) {
        extraRef.current = 0;
        setExtraSpace(0);
      }
      return;
    }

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
            // Ô đang được kéo thì đang bay theo con trỏ (định vị theo màn
            // hình), không còn thuộc dòng chảy của trang nữa. Đo nó sẽ ra
            // một con số vô nghĩa, và lát cắt phình ra hàng nghìn điểm ảnh
            // ngay giữa lúc kéo — trang nhảy loạn, không tài nào kéo xuống
            // dưới được.
            if (getComputedStyle(node).position === "fixed") return;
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
  }, [growToFit]);

  return (
    <div
      ref={ref}
      className="relative bg-white"
      style={{ paddingBottom: extraSpace, zIndex: stackOrder }}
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
