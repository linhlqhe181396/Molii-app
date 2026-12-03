"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { fileUrlFromId } from "@/components/blocks/assetUrl";
import ResizeGrip, { type BlockSize } from "@/components/blocks/ResizeGrip";
import BlockTextScope from "./BlockTextScope";
import { PageMarks } from "./PageRender";
import {
  MAX_MARK_THICKNESS_PX,
  MIN_MARK_THICKNESS_PX,
  MIN_MARK_WIDTH_PCT,
  emptyTextNode,
  fontCss,
  newMark,
  newNodeId,
  type Align,
  type FontKey,
  type ImageNode,
  type PageContent,
  type PageNode,
  type PageMark,
  type TableNode,
  type TextNode,
} from "@/lib/pageContent";
import EditableHtml from "./EditableHtml";
import { PAGE_WIDTH_PX } from "./PageRender";

export interface OverlayItem {
  blockId: number;
  xPct: number;
  yPx: number;
  widthPct: number;
  heightPx: number | null;
}

interface Props {
  entryId: number;
  content: PageContent;
  onChange: (content: PageContent) => void;

  canvasHeight: number;
  onCanvasHeight: (px: number) => void;

  /** Ô bài tập kiểu ĐÈ — không nằm trong dòng chảy nội dung */
  overlays: OverlayItem[];
  onMoveOverlay: (blockId: number, xPct: number, yPx: number) => void;
  renderOverlay: (blockId: number) => ReactNode;

  /** Ô bài tập kiểu CHÈN — nằm giữa nội dung */
  renderInlineExercise: (blockId: number) => ReactNode;

  /** Kích thước hiện tại của một ô, để vẽ tay nắm kéo giãn */
  getBlockSize: (blockId: number) => BlockSize;
  /** Phông, cỡ, màu chữ, căn lề áp cho phần nhập chữ của một ô */
  getBlockStyle: (blockId: number) => {
    fontKey: string | null;
    fontSize: number | null;
    textColor: string | null;
    textAlign: string | null;
    textFlags: string | null;
  };
  /** final = false: mới kéo dở, chỉ vẽ lại. true: ghi xuống máy chủ. */
  onResizeBlock: (blockId: number, size: BlockSize, final: boolean) => void;

  /** Dán ảnh vào một đoạn văn — trả về mã ảnh đã tải lên, null nếu hỏng */
  uploadImage: (file: File) => Promise<number | null>;

  /** Đang bật công cụ bôi màu hay không, bôi bằng màu gì, dải dày bao nhiêu */
  marking: boolean;
  markColor: string;
  markThickness: number;

  /** Khối đang được chọn, để thanh công cụ bên phải biết áp vào đâu */
  selectedId: string | null;
  onSelect: (id: string | null) => void;

  /**
   * Ô BÀI TẬP đang được chọn.
   *
   * Tách riêng khỏi selectedId vì ô bài tập kiểu ĐÈ không phải một khối trong
   * dòng chảy nội dung — nó không có mặt trong danh sách khối, nên trước đây
   * bấm vào nó không chọn được gì và thanh định dạng chữ của ô bài tập không
   * bao giờ hiện ra với loại ô này.
   */
  selectedBlockId: number | null;
  onSelectBlock: (blockId: number | null) => void;
}

/**
 * Vùng soạn giáo trình.
 *
 * TRANG KHÔNG PHẢI MỘT TỜ GIẤY. Nó là một dải dọc dài tùy ý: gõ thêm chữ thì
 * dài ra, kéo một ô bài tập xuống dưới đáy thì cũng tự dài ra theo. Không có
 * chuyện "hết trang phải sang trang mới".
 *
 * Chiều cao thật = số lớn hơn giữa (chiều cao nội dung tự nhiên) và (chiều
 * cao admin đã kéo). Nhờ vậy xóa bớt chữ đi thì trang không đột ngột co lại
 * làm mấy ô đè ở dưới rơi ra ngoài.
 */
export default function PageEditor({
  entryId,
  content,
  onChange,
  canvasHeight,
  onCanvasHeight,
  overlays,
  onMoveOverlay,
  renderOverlay,
  renderInlineExercise,
  getBlockSize,
  getBlockStyle,
  onResizeBlock,
  uploadImage,
  marking,
  markColor,
  markThickness,
  selectedId,
  onSelect,
  selectedBlockId,
  onSelectBlock,
}: Props) {
  const flowRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [flowHeight, setFlowHeight] = useState(0);

  // Theo dõi chiều cao thật của phần nội dung, để trang tự dài ra khi gõ thêm
  useEffect(() => {
    const el = flowRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFlowHeight(el.offsetHeight));
    ro.observe(el);
    setFlowHeight(el.offsetHeight);
    return () => ro.disconnect();
  }, [entryId]);

  const lowestOverlay = overlays.reduce(
    (m, o) => Math.max(m, o.yPx + (o.heightPx ?? 180)),
    0,
  );
  const height = Math.max(canvasHeight, flowHeight + 40, lowestOverlay + 60);

  // Chiều cao mới nhất, để hàm kéo đọc được mà không phải nằm trong danh sách
  // phụ thuộc của mọi useCallback
  const heightRef = useRef(height);
  heightRef.current = height;

  /** Khung cuộn gần nhất bao quanh trang — dùng để tự cuộn lúc kéo. */
  function scroller(): HTMLElement | null {
    let el: HTMLElement | null = canvasRef.current?.parentElement ?? null;
    while (el) {
      const oy = getComputedStyle(el).overflowY;
      if (oy === "auto" || oy === "scroll") return el;
      el = el.parentElement;
    }
    return null;
  }

  // ───────── Sửa danh sách khối ─────────

  const setNodes = useCallback(
    // GIỮ LẠI marks. Quên một chữ ở đây là mọi vệt màu trên trang biến mất
    // ngay khi admin gõ thêm một chữ — vì mỗi lần gõ đều đi qua đường này.
    (nodes: PageNode[]) => onChange({ nodes, marks: content.marks }),
    [onChange, content.marks],
  );

  const updateNode = useCallback(
    (id: string, patch: Partial<PageNode>) => {
      setNodes(
        content.nodes.map((n) =>
          n.id === id ? ({ ...n, ...patch } as PageNode) : n,
        ),
      );
    },
    [content.nodes, setNodes],
  );

  const removeNode = useCallback(
    (id: string) => {
      setNodes(content.nodes.filter((n) => n.id !== id));
      if (selectedId === id) onSelect(null);
    },
    [content.nodes, setNodes, selectedId, onSelect],
  );

  const moveNode = useCallback(
    (id: string, dir: -1 | 1) => {
      const i = content.nodes.findIndex((n) => n.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= content.nodes.length) return;
      const next = [...content.nodes];
      [next[i], next[j]] = [next[j], next[i]];
      setNodes(next);
    },
    [content.nodes, setNodes],
  );

  /** Chuyển một khối tới vị trí bất kỳ trong danh sách. */
  const reorder = useCallback(
    (from: number, to: number) => {
      if (from === to || from < 0) return;
      const next = [...content.nodes];
      const [moved] = next.splice(from, 1);
      // Bỏ ra rồi thì mọi vị trí phía sau lùi lại một bậc
      next.splice(from < to ? to - 1 : to, 0, moved);
      setNodes(next);
    },
    [content.nodes, setNodes],
  );

  // ───────── Kéo khối để đổi chỗ ─────────
  //
  // Cầm vào tay nắm bên trái rồi kéo. Một vạch cam hiện ra giữa hai khối cho
  // biết thả xuống thì nó chen vào đâu — những khối phía dưới tự đẩy xuống.

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [dropAt, setDropAt] = useState<number | null>(null);
  const dragNodeRef = useRef<string | null>(null);

  // Vị trí thả cũng giữ trong một ref song song với state.
  //
  // VÌ SAO PHẢI CÓ CẢ HAI: state để vẽ vạch cam, ref để lúc thả tay đọc ra
  // ngay. Trước đây tôi đọc bằng cách gọi setDropAt(slot => …) rồi sắp xếp
  // lại ngay bên trong hàm đó — mà hàm cập nhật state của React được gọi
  // TRONG LÚC VẼ, nên nó lại đi gọi setState của thành phần cha giữa chừng.
  // React báo lỗi "Cannot update a component while rendering a different
  // component", và cú kéo hỏng.
  const dropAtRef = useRef<number | null>(null);

  const setDrop = useCallback((slot: number | null) => {
    dropAtRef.current = slot;
    setDropAt(slot);
  }, []);

  /** Nhìn vị trí con trỏ, đoán ra nó đang muốn chen vào khe thứ mấy. */
  function slotFor(clientY: number): number {
    const rows = content.nodes.map((n) => rowRefs.current.get(n.id));
    for (let i = 0; i < rows.length; i++) {
      const el = rows[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      // Qua khỏi nửa trên của khối thì tính là chen TRƯỚC khối đó
      if (clientY < r.top + r.height / 2) return i;
    }
    return content.nodes.length;
  }

  function startNodeDrag(e: React.MouseEvent, nodeId: string) {
    e.preventDefault();
    e.stopPropagation();
    dragNodeRef.current = nodeId;
    setDrop(slotFor(e.clientY));

    function move(ev: MouseEvent) {
      setDrop(slotFor(ev.clientY));
    }

    function up() {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";

      const id = dragNodeRef.current;
      const slot = dropAtRef.current;
      dragNodeRef.current = null;
      setDrop(null);

      // Sắp xếp lại SAU khi đã dọn dẹp, ở ngoài mọi hàm cập nhật state
      if (id != null && slot != null) {
        reorder(
          content.nodes.findIndex((n) => n.id === id),
          slot,
        );
      }
    }

    document.body.style.userSelect = "none";
    document.body.style.cursor = "grabbing";
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  // ───────── Kéo ô đè ─────────

  const dragRef = useRef<{
    blockId: number;
    dx: number;
    dy: number;
  } | null>(null);

  function startDrag(e: React.MouseEvent, o: OverlayItem) {
    e.preventDefault();
    e.stopPropagation();

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();

    dragRef.current = {
      blockId: o.blockId,
      // Giữ đúng điểm người ta bấm vào, để ô không nhảy giật lúc bắt đầu kéo
      dx: e.clientX - (rect.left + (o.xPct / 100) * rect.width),
      dy: e.clientY - (rect.top + o.yPx),
    };

    // ── Chỗ đứng của những ô đè KHÁC, đo một lần lúc bắt đầu kéo ──
    //
    // Ô đè được phép nằm chồng lên chữ, ảnh, bảng — đó là công dụng của nó.
    // Nhưng hai ô đè chồng nhau thì ô dưới bị che mất một nửa và không ai bấm
    // vào được, nên chỗ nào đã có ô thì không đặt thêm ô nữa.
    //
    // Đo bằng điểm ảnh thật lấy từ màn hình chứ không tính lại từ phần trăm:
    // chiều cao của ô do nội dung bên trong quyết định, chỉ màn hình mới biết.
    const others = overlays
      .filter((x) => x.blockId !== o.blockId)
      .map((x) => {
        const el = document.getElementById(`overlay-${x.blockId}`);
        return {
          left: (x.xPct / 100) * rect.width,
          top: x.yPx,
          width: el?.offsetWidth ?? (x.widthPct / 100) * rect.width,
          height: el?.offsetHeight ?? x.heightPx ?? 180,
        };
      });

    const selfEl = document.getElementById(`overlay-${o.blockId}`);
    const selfW = selfEl?.offsetWidth ?? (o.widthPct / 100) * rect.width;
    const selfH = selfEl?.offsetHeight ?? o.heightPx ?? 180;

    /** Đặt ô vào chỗ này thì có đụng ô nào không? */
    function blocked(leftPx: number, topPx: number): boolean {
      return others.some(
        (b) =>
          leftPx < b.left + b.width &&
          leftPx + selfW > b.left &&
          topPx < b.top + b.height &&
          topPx + selfH > b.top,
      );
    }

    // Vị trí hợp lệ gần nhất, để khi đụng ô khác thì đứng lại chứ không nhảy
    let okX = (o.xPct / 100) * rect.width;
    let okY = o.yPx;

    // ĐANG chồng nhau sẵn từ trước thì tạm bỏ luật cấm chồng, nếu không ô bị
    // khoá cứng tại chỗ và không tài nào gỡ ra được. Rời khỏi nhau rồi thì
    // luật có hiệu lực trở lại.
    let tangled = blocked(okX, okY);

    // Con trỏ ở gần mép nào của khung cuộn, để biết có phải tự cuộn không
    let edge = 0;

    function move(ev: MouseEvent) {
      const d = dragRef.current;
      if (!d || !canvasRef.current) return;
      const r = canvasRef.current.getBoundingClientRect();

      const wantX = Math.max(
        0,
        Math.min(r.width * 0.95, ev.clientX - d.dx - r.left),
      );
      const wantY = Math.max(0, Math.round(ev.clientY - d.dy - r.top));

      if (tangled) {
        okX = wantX;
        okY = wantY;
        tangled = blocked(wantX, wantY);
      }
      // Thử cả hai trục; vướng thì thử trượt theo từng trục một, để ô còn men
      // được dọc theo cạnh ô kia thay vì dính cứng tại chỗ.
      else if (!blocked(wantX, wantY)) {
        okX = wantX;
        okY = wantY;
      } else if (!blocked(wantX, okY)) {
        okX = wantX;
      } else if (!blocked(okX, wantY)) {
        okY = wantY;
      }

      const xPct = Math.max(0, Math.min(95, (okX / r.width) * 100));
      const yPx = okY;

      onMoveOverlay(d.blockId, Math.round(xPct * 10) / 10, yPx);

      // Kéo quá đáy thì trang tự dài ra, không phải dừng lại đi kéo mép dưới
      if (yPx + 220 > heightRef.current) {
        onCanvasHeight(yPx + 320);
      }

      // Chạm mép trên hoặc mép dưới khung cuộn thì cuộn theo
      const box = scroller()?.getBoundingClientRect();
      if (box) {
        const ZONE = 70;
        if (ev.clientY > box.bottom - ZONE) edge = 1;
        else if (ev.clientY < box.top + ZONE) edge = -1;
        else edge = 0;
      }
    }

    // Cuộn bằng bộ đếm giờ chứ không cuộn trong lúc di chuột: giữ chuột đứng
    // yên ở mép thì không còn sự kiện di chuột nào nữa, mà lúc đó mới đúng là
    // lúc cần cuộn tiếp.
    const scrollTimer = window.setInterval(() => {
      if (edge === 0) return;
      const sc = scroller();
      if (sc) sc.scrollTop += edge * 14;
    }, 16);

    function up() {
      dragRef.current = null;
      window.clearInterval(scrollTimer);
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.style.userSelect = "";
    }

    document.body.style.userSelect = "none";
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  // ───────── Bôi màu tự do ─────────

  const [markDraft, setMarkDraft] = useState<{
    yPx: number;
    x1: number;
    x2: number;
  } | null>(null);

  const marks = content.marks ?? [];

  const setMarks = useCallback(
    (next: PageMark[]) => onChange({ nodes: content.nodes, marks: next }),
    [content.nodes, onChange],
  );

  function point(clientX: number, clientY: number) {
    const r = canvasRef.current!.getBoundingClientRect();
    return {
      xPct: Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)),
      yPx: Math.max(0, Math.round(clientY - r.top)),
    };
  }

  function startMark(e: React.MouseEvent) {
    e.preventDefault();
    const start = point(e.clientX, e.clientY);
    setMarkDraft({ yPx: start.yPx, x1: start.xPct, x2: start.xPct });

    let last = start.xPct;

    function move(ev: MouseEvent) {
      const p = point(ev.clientX, ev.clientY);
      last = p.xPct;
      setMarkDraft((d) => (d ? { ...d, x2: p.xPct } : d));
    }

    function up() {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);

      const left = Math.min(start.xPct, last);
      const width = Math.abs(last - start.xPct);
      setMarkDraft(null);

      // Kéo quá ngắn thì coi như bấm nhầm
      if (width >= MIN_MARK_WIDTH_PCT) {
        setMarks([
          ...marks,
          newMark(left, start.yPx, width, markColor, markThickness),
        ]);
      }
      // CỐ Ý KHÔNG tắt chế độ bôi ở đây. Bôi màu hầu như không bao giờ chỉ
      // một vệt; bắt bấm lại nút cho từng vệt là bắt làm thừa. Muốn dừng thì
      // bấm lại đúng cái nút đã bật nó lên.
    }

    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  /** Kéo mép dưới một vệt màu để đổi độ dày của RIÊNG vệt đó. */
  function startMarkResize(e: React.MouseEvent, m: PageMark) {
    e.preventDefault();
    e.stopPropagation();
    const y0 = e.clientY;
    const h0 = m.heightPx;
    const base = marks;

    function move(ev: MouseEvent) {
      const h = Math.max(
        MIN_MARK_THICKNESS_PX,
        Math.min(MAX_MARK_THICKNESS_PX, Math.round(h0 + (ev.clientY - y0))),
      );
      setMarks(base.map((x) => (x.id === m.id ? { ...x, heightPx: h } : x)));
    }

    function up() {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    }

    document.body.style.userSelect = "none";
    document.body.style.cursor = "ns-resize";
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  // ───────── Kéo khối chữ / bảng sang trái phải ─────────

  /**
   * Đẩy một khối chữ hoặc một bảng sang ngang.
   *
   * Không dùng toạ độ tuyệt đối như ô đè: khối vẫn nằm trong dòng chảy nội
   * dung, chỉ là chừa một khoảng lề trái. Nhờ vậy gõ thêm chữ ở khối trên thì
   * nó vẫn tự trôi xuống, không bị bỏ lại một chỗ cố định.
   */
  function startSlide(
    e: React.MouseEvent,
    nodeId: string,
    startOffset: number,
    widthPct: number,
  ) {
    e.preventDefault();
    e.stopPropagation();
    const box = Math.max(1, canvasRef.current?.offsetWidth ?? PAGE_WIDTH_PX);
    const x0 = e.clientX;

    function move(ev: MouseEvent) {
      const moved = ((ev.clientX - x0) / box) * 100;
      // Không cho đẩy quá mép phải: lề trái + bề rộng luôn nằm trong trang
      const next = Math.max(
        0,
        Math.min(100 - widthPct, startOffset + moved),
      );
      updateNode(nodeId, {
        offsetPct: Math.round(next * 10) / 10,
      } as Partial<PageNode>);
    }

    function up() {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    }

    document.body.style.userSelect = "none";
    document.body.style.cursor = "ew-resize";
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  /**
   * Kéo MÉP TRÁI của một khối chữ / bảng.
   *
   * Khác mép phải: kéo mép trái phải đổi CẢ HAI thứ cùng lúc — lề trái tăng
   * lên bao nhiêu thì bề rộng phải hụt đi đúng bấy nhiêu, nếu không thì mép
   * phải cũng chạy theo và cảm giác như đang kéo cả khối.
   */
  function startLeftEdge(
    e: React.MouseEvent,
    nodeId: string,
    offset0: number,
    width0: number,
  ) {
    e.preventDefault();
    e.stopPropagation();
    const box = Math.max(1, canvasRef.current?.offsetWidth ?? PAGE_WIDTH_PX);
    const x0 = e.clientX;
    const right = offset0 + width0; // mép phải đứng yên trong suốt cú kéo

    function move(ev: MouseEvent) {
      const moved = ((ev.clientX - x0) / box) * 100;
      const offset = Math.max(0, Math.min(right - 10, offset0 + moved));
      updateNode(nodeId, {
        offsetPct: Math.round(offset * 10) / 10,
        widthPct: Math.round((right - offset) * 10) / 10,
      } as Partial<PageNode>);
    }

    function up() {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    }

    document.body.style.userSelect = "none";
    document.body.style.cursor = "ew-resize";
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  /**
   * Bọc khối chữ hoặc bảng bằng khung có tay nắm — hệt như ô bài tập.
   *
   * Ba tay nắm kéo giãn ở mép phải / mép dưới / góc, thêm một tay nắm ↔ ở
   * trên để đẩy khối sang trái phải. Bỏ trống hết thì khối vẫn kín trang như
   * cũ, nên giáo trình đã soạn không đổi dáng.
   */
  const flowBox = (n: TextNode | TableNode, inner: ReactNode) => {
    const size: BlockSize = {
      widthPct: n.widthPct ?? 100,
      heightPx: n.heightPx ?? null,
    };
    const offset = n.offsetPct ?? 0;

    // Chưa từng kéo chiều cao thì lấy chiều cao ĐANG hiển thị làm mốc, không
    // thì cú kéo đầu tiên làm khối nhảy về một con số bịa ra.
    const liveHeight = () =>
      size.heightPx ??
      document.getElementById(`box-${n.id}`)?.offsetHeight ??
      120;

    const resize = (next: BlockSize) => {
      // Mép trái đứng yên: kéo mép phải chỉ được nới tới sát mép trang, chứ
      // không đẩy cả khối trượt sang trái.
      const width = Math.max(10, Math.min(next.widthPct, 100 - offset));
      updateNode(n.id, {
        widthPct: Math.round(width * 10) / 10,
        heightPx: next.heightPx,
      } as Partial<PageNode>);
    };

    const on = selectedId === n.id;

    return (
      <div
        id={`box-${n.id}`}
        className={[
          "group/box relative rounded-md",
          // Viền phải ôm ĐÚNG khối. Trước đây viền vẽ ở lớp vỏ ngoài — lớp
          // luôn rộng bằng cả trang — nên thu khối lại thì vẫn thấy một
          // đường viền chạy hết khổ giấy, trông như khối không hề hẹp đi.
          on
            ? "ring-2 ring-[var(--cp-primary)]"
            : "hover:ring-1 hover:ring-[var(--cp-border-strong)]",
        ].join(" ")}
        style={{ width: `${size.widthPct}%`, marginLeft: `${offset}%` }}
      >
        <div
          className={size.heightPx ? "cp-scroll overflow-auto" : undefined}
          style={{ height: size.heightPx ?? undefined }}
        >
          {inner}
        </div>

        {/* Đẩy cả khối sang ngang. Hiện sẵn khi khối đang được chọn chứ
            không đợi rê chuột — tay nắm chỉ hiện lúc hover thì phải mò mới
            thấy. */}
        <span
          onMouseDown={(e) => startSlide(e, n.id, offset, size.widthPct)}
          title="Kéo để đẩy khối sang trái hoặc phải"
          className={[
            "absolute -top-3 left-1/2 z-20 flex h-5 w-12 -translate-x-1/2 cursor-ew-resize items-center justify-center gap-1 rounded-full border border-[var(--cp-border-strong)] bg-white text-[11px] text-[var(--cp-primary)] shadow-sm transition",
            on ? "opacity-100" : "opacity-0 group-hover/box:opacity-100",
          ].join(" ")}
        >
          ↔
        </span>

        {/* Tay nắm mép TRÁI */}
        <span
          onMouseDown={(e) => startLeftEdge(e, n.id, offset, size.widthPct)}
          title="Kéo mép trái để thu khối vào từ bên trái"
          className={[
            "absolute -left-1 top-0 z-20 flex h-full w-2.5 cursor-ew-resize items-center justify-center transition",
            on ? "opacity-100" : "opacity-0 group-hover/box:opacity-100",
          ].join(" ")}
        >
          <span className="h-10 w-1.5 rounded-full bg-[var(--cp-primary)] shadow" />
        </span>

        <ResizeGrip
          variant="edge"
          size={size}
          minWidthPct={10}
          minHeightPx={30}
          containerWidth={() => canvasRef.current?.offsetWidth ?? PAGE_WIDTH_PX}
          currentHeight={liveHeight}
          onResize={(next) => resize(next)}
        />
        <ResizeGrip
          variant="bottom"
          size={size}
          minWidthPct={10}
          minHeightPx={30}
          containerWidth={() => canvasRef.current?.offsetWidth ?? PAGE_WIDTH_PX}
          currentHeight={liveHeight}
          onResize={(next) => resize(next)}
        />
        <ResizeGrip
          variant="corner"
          size={size}
          minWidthPct={10}
          minHeightPx={30}
          containerWidth={() => canvasRef.current?.offsetWidth ?? PAGE_WIDTH_PX}
          currentHeight={liveHeight}
          onResize={(next) => resize(next)}
        />
      </div>
    );
  };

  // ───────── Kéo đáy trang cho dài ra ─────────

  function startResizeCanvas(e: React.MouseEvent) {
    e.preventDefault();
    const startY = e.clientY;
    const startH = height;

    function move(ev: MouseEvent) {
      onCanvasHeight(Math.max(300, Math.round(startH + (ev.clientY - startY))));
    }
    function up() {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    }

    document.body.style.userSelect = "none";
    document.body.style.cursor = "ns-resize";
    document.addEventListener("mousemove", move);
    document.addEventListener("mouseup", up);
  }

  /**
   * Bọc một ô bài tập bằng khung có tay nắm kéo giãn.
   *
   * Bề rộng theo phần trăm bề rộng trang, chiều cao theo điểm ảnh — cùng lý
   * do với ô đè: trang co giãn được nên phần trăm chiều dọc là con số vô
   * nghĩa. Bấm đúp vào tay nắm dưới để trả chiều cao về tự động.
   */
  const framed = (blockId: number, inner: ReactNode, overlay: boolean) => {
    const size = getBlockSize(blockId);
    const on = selectedBlockId === blockId;
    return (
      <div
        // Bấm vào đâu trong ô cũng coi là chọn ô đó, để thanh bên phải hiện
        // ngay phần định dạng chữ của ô — kể cả ô kiểu ĐÈ.
        onMouseDown={() => onSelectBlock(blockId)}
        className={[
          "group/box relative rounded-md",
          size.heightPx ? "cp-scroll overflow-y-auto" : "",
          on ? "ring-2 ring-[var(--cp-primary)] ring-offset-2" : "",
        ].join(" ")}
        style={{
          width: overlay ? "100%" : `${size.widthPct}%`,
          height: size.heightPx ?? undefined,
        }}
      >
        <BlockTextScope {...getBlockStyle(blockId)}>{inner}</BlockTextScope>

        <ResizeGrip
          variant="edge"
          size={size}
          containerWidth={() => canvasRef.current?.offsetWidth ?? PAGE_WIDTH_PX}
          currentHeight={() => size.heightPx ?? 200}
          onResize={(next, final) => onResizeBlock(blockId, next, final)}
        />
        <ResizeGrip
          variant="bottom"
          size={size}
          containerWidth={() => canvasRef.current?.offsetWidth ?? PAGE_WIDTH_PX}
          currentHeight={() => size.heightPx ?? 200}
          onResize={(next, final) => onResizeBlock(blockId, next, final)}
        />
        <ResizeGrip
          variant="corner"
          size={size}
          containerWidth={() => canvasRef.current?.offsetWidth ?? PAGE_WIDTH_PX}
          currentHeight={() => size.heightPx ?? 200}
          onResize={(next, final) => onResizeBlock(blockId, next, final)}
        />
      </div>
    );
  };

  /** Dán ảnh trong một đoạn văn: tải lên rồi chèn thành khối ảnh ngay sau. */
  const pasteImageAfter = useCallback(
    async (nodeId: string, file: File) => {
      const assetId = await uploadImage(file);
      if (assetId == null) return;

      const i = content.nodes.findIndex((n) => n.id === nodeId);
      const at = i < 0 ? content.nodes.length : i + 1;
      const next = [...content.nodes];
      next.splice(at, 0, makeImageNode(assetId));
      setNodes(next);
    },
    [content.nodes, setNodes, uploadImage],
  );

  const framedInline = (blockId: number) =>
    framed(blockId, renderInlineExercise(blockId), false);

  return (
    <div className="mx-auto w-full" style={{ maxWidth: PAGE_WIDTH_PX }}>
      <div
        ref={canvasRef}
        onMouseDown={(e) => {
          if (e.target === canvasRef.current) {
            onSelect(null);
            onSelectBlock(null);
          }
        }}
        className="relative rounded-lg border border-[var(--cp-border)] bg-white shadow-sm"
        style={{ height }}
      >
        {/* Vệt màu nằm DƯỚI chữ, hoà màu nhân nên chữ vẫn đọc xuyên qua */}
        <PageMarks marks={marks} />

        {/* Nút xóa từng vệt — chỉ hiện khi rê chuột vào đúng vệt đó */}
        {marks.map((m) => (
          <div
            key={`hit-${m.id}`}
            className="group/mk absolute z-[6]"
            style={{
              left: `${m.xPct}%`,
              top: m.yPx,
              width: `${m.widthPct}%`,
              height: m.heightPx,
            }}
          >
            <button
              type="button"
              title="Xóa vệt màu"
              onClick={() => setMarks(marks.filter((x) => x.id !== m.id))}
              className="absolute -right-2 -top-2 hidden h-4 w-4 items-center justify-center rounded-full bg-[var(--cp-danger)] text-[10px] text-white group-hover/mk:flex"
            >
              ×
            </button>

            {/* Kéo mép dưới để vệt này dày lên hay mảnh đi */}
            <span
              onMouseDown={(e) => startMarkResize(e, m)}
              title="Kéo để đổi độ dày vệt màu"
              className="absolute -bottom-1 left-1/2 hidden h-1.5 w-10 -translate-x-1/2 cursor-ns-resize rounded-full bg-[var(--cp-primary)] shadow group-hover/mk:block"
            />
          </div>
        ))}

        {/* Vệt đang kéo dở */}
        {markDraft && (
          <div
            className="pointer-events-none absolute z-[5]"
            style={{
              left: `${Math.min(markDraft.x1, markDraft.x2)}%`,
              top: markDraft.yPx,
              width: `${Math.abs(markDraft.x2 - markDraft.x1)}%`,
              height: markThickness,
              background: markColor,
              mixBlendMode: "multiply",
              opacity: 0.7,
              borderRadius: 3,
            }}
          />
        )}

        {/* ───────── Dòng chảy nội dung ───────── */}
        <div ref={flowRef} className="px-8 py-6">
          {content.nodes.length === 0 && (
            <p className="py-16 text-center text-sm text-[var(--cp-text-muted)]">
            </p>
          )}

          {content.nodes.map((n, i) => (
            <div key={n.id}>
              {dropAt === i && <DropLine />}

              <NodeShell
                selected={selectedId === n.id}
                // Khối chữ và bảng tự vẽ viền quanh CHÍNH NÓ (xem flowBox),
                // nên vỏ ngoài rộng bằng cả trang không được vẽ nữa — hai
                // viền lồng nhau thì viền ngoài nói dối về bề rộng thật.
                outline={!(n.kind === "text" || n.kind === "table")}
                dragging={dragNodeRef.current === n.id}
                onSelect={() => onSelect(n.id)}
                onDragStart={(e) => startNodeDrag(e, n.id)}
                onUp={i > 0 ? () => moveNode(n.id, -1) : undefined}
                onDown={
                  i < content.nodes.length - 1
                    ? () => moveNode(n.id, 1)
                    : undefined
                }
                onRemove={() => removeNode(n.id)}
                innerRef={(el) => {
                  if (el) rowRefs.current.set(n.id, el);
                  else rowRefs.current.delete(n.id);
                }}
              >
                {(() => {
                  const inner = (
                    <NodeEditor
                      node={n}
                      entryId={entryId}
                      onChange={(patch) => updateNode(n.id, patch)}
                      onSelect={() => onSelect(n.id)}
                      onImagePaste={(file) => pasteImageAfter(n.id, file)}
                      renderInlineExercise={framedInline}
                    />
                  );
                  // Chỉ khối chữ và bảng mới kéo giãn được. Ảnh đã có thanh
                  // chỉnh bề rộng riêng, khoảng trắng thì kéo chiều cao, còn ô
                  // bài tập tự có khung tay nắm của nó.
                  return n.kind === "text" || n.kind === "table"
                    ? flowBox(n, inner)
                    : inner;
                })()}
              </NodeShell>
            </div>
          ))}

          {dropAt === content.nodes.length && <DropLine />}
        </div>

        {/* ───────── Ô bài tập kiểu ĐÈ ───────── */}
        {overlays.map((o) => (
          <div
            key={o.blockId}
            id={`overlay-${o.blockId}`}
            className="group/box absolute z-10"
            style={{
              left: `${o.xPct}%`,
              top: o.yPx,
              width: `${o.widthPct}%`,
            }}
          >
            {/* Tay cầm để kéo, treo NGOÀI khung. Nằm trong khung thì nó đẩy
                nội dung xuống và vị trí admin thấy sẽ lệch với học viên. */}
            <div
              onMouseDown={(e) => startDrag(e, o)}
              title="Kéo để đổi chỗ"
              className="absolute -top-[24px] left-0 right-0 flex cursor-move items-center gap-2 rounded-t-md bg-[var(--cp-primary)] px-2 py-0.5 text-[11px] text-white opacity-0 transition group-hover/box:opacity-100"
            >
              ✥ Ô đè
              <span className="ml-auto tabular-nums opacity-80">
                {Math.round(o.xPct)}% · {o.yPx}px
              </span>
            </div>

            <div
              aria-hidden
              className="pointer-events-none absolute left-0 right-0 top-0 border-t border-dashed border-[var(--cp-primary)] opacity-0 group-hover/box:opacity-70"
            />

            {framed(o.blockId, renderOverlay(o.blockId), true)}
          </div>
        ))}

        {/* Bật công cụ bôi màu thì phủ một lớp bắt chuột lên cả trang */}
        {marking && (
          <div
            onMouseDown={startMark}
            className="absolute inset-0 z-30 cursor-crosshair"
          />
        )}

        {/* ───────── Tay kéo dài trang ───────── */}
        <div
          onMouseDown={startResizeCanvas}
          title="Kéo xuống để trang dài thêm"
          className="absolute -bottom-1 left-0 right-0 z-20 flex h-3 cursor-ns-resize items-center justify-center"
        >
          <span className="h-1.5 w-16 rounded-full bg-[var(--cp-border-strong)] transition hover:bg-[var(--cp-primary)]" />
        </div>
      </div>

      <p className="mt-2 text-center text-xs text-[var(--cp-text-muted)]">
        Cao {height}px · kéo mép dưới để dài thêm
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Vỏ ngoài của một khối: viền khi chọn, nút lên/xuống/xóa
// ─────────────────────────────────────────────────────────────

function DropLine() {
  return (
    <div className="pointer-events-none my-0.5 h-0.5 rounded-full bg-[var(--cp-primary)]" />
  );
}

function NodeShell({
  selected,
  outline = true,
  dragging,
  onSelect,
  onDragStart,
  onUp,
  onDown,
  onRemove,
  innerRef,
  children,
}: {
  selected: boolean;
  /** false = để khối bên trong tự vẽ viền của nó */
  outline?: boolean;
  dragging: boolean;
  onSelect: () => void;
  onDragStart: (e: React.MouseEvent) => void;
  onUp?: () => void;
  onDown?: () => void;
  onRemove: () => void;
  innerRef: (el: HTMLDivElement | null) => void;
  children: ReactNode;
}) {
  return (
    <div
      ref={innerRef}
      onMouseDown={onSelect}
      className={[
        // pl-6 để chừa chỗ cho tay nắm kéo. Chừa chỗ CỐ ĐỊNH chứ không
        // chỉ khi rê chuột: tay nắm nằm ngoài khung thì giữa khung và nó có
        // một khe trống, chuột đi qua khe đó là mất hover và tay nắm biến
        // mất trước khi kịp bấm.
        "group/node relative rounded-md py-0.5 pl-6 pr-1 transition",
        dragging ? "opacity-40" : "",
        !outline
          ? ""
          : selected
            ? "ring-2 ring-[var(--cp-primary)]"
            : "hover:ring-1 hover:ring-[var(--cp-border-strong)]",
      ].join(" ")}
    >
      {/* Tay nắm để kéo đổi chỗ. Cao bằng cả khối nên đưa chuột vào đâu
          cũng cầm được, không phải nhắm đúng một ô vuông bé tí. */}
      <span
        onMouseDown={onDragStart}
        title="Kéo để đổi chỗ khối này"
        className="absolute left-0 top-0 z-20 flex h-full w-5 cursor-grab select-none items-center justify-center rounded-l-md text-[11px] leading-none text-[var(--cp-text-muted)] opacity-0 transition group-hover/node:opacity-100 hover:bg-[var(--cp-primary-soft)] hover:text-[var(--cp-primary)]"
      >
        ⋮⋮
      </span>

      <div className="absolute -right-1 -top-2 z-20 flex gap-0.5 opacity-0 transition group-hover/node:opacity-100">
        <MiniBtn label="↑" title="Lên trên" onClick={onUp} />
        <MiniBtn label="↓" title="Xuống dưới" onClick={onDown} />
        <MiniBtn label="×" title="Xóa khối" onClick={onRemove} danger />
      </div>
      {children}
    </div>
  );
}

function MiniBtn({
  label,
  title,
  onClick,
  danger,
}: {
  label: string;
  title: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={!onClick}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={[
        "flex h-5 w-5 items-center justify-center rounded border bg-white text-xs shadow-sm disabled:opacity-30",
        danger
          ? "border-[var(--cp-danger)] text-[var(--cp-danger)]"
          : "border-[var(--cp-border-strong)]",
      ].join(" ")}
    >
      {label}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────
// Ruột của từng loại khối
// ─────────────────────────────────────────────────────────────

function NodeEditor({
  node,
  entryId,
  onChange,
  onSelect,
  onImagePaste,
  renderInlineExercise,
}: {
  node: PageNode;
  entryId: number;
  onChange: (patch: Partial<PageNode>) => void;
  onSelect: () => void;
  onImagePaste: (file: File) => void;
  renderInlineExercise: (blockId: number) => ReactNode;
}) {
  if (node.kind === "text") {
    const t = node as TextNode;
    return (
      <EditableHtml
        value={t.html}
        resetKey={`${entryId}-${t.id}`}
        onFocus={onSelect}
        onChange={(html) => onChange({ html } as Partial<PageNode>)}
        onImagePaste={onImagePaste}
        placeholder="Gõ nội dung, hoặc dán thẳng ảnh vào đây…"
        className="whitespace-pre-wrap break-words"
        style={{
          fontFamily: fontCss(t.font),
          fontSize: t.size,
          lineHeight: t.lineHeight ?? 1.7,
          textAlign: t.align,
          background: t.bg || undefined,
          padding: t.bg ? "6px 10px" : undefined,
          borderRadius: t.bg ? 6 : undefined,
        }}
      />
    );
  }

  if (node.kind === "image") {
    const im = node as ImageNode;
    const justify =
      im.align === "center"
        ? "center"
        : im.align === "right"
          ? "flex-end"
          : "flex-start";
    return (
      <figure className="my-2 flex flex-col" style={{ alignItems: justify }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fileUrlFromId(im.assetId)}
          alt={im.caption || "Ảnh"}
          style={{ width: `${im.widthPct}%` }}
          className="h-auto rounded-md"
        />
        <input
          value={im.caption ?? ""}
          onChange={(e) =>
            onChange({ caption: e.target.value } as Partial<PageNode>)
          }
          placeholder="Chú thích ảnh (bỏ trống nếu không cần)"
          className="mt-1 w-full border-none bg-transparent text-xs text-[var(--cp-text-muted)] outline-none"
        />
      </figure>
    );
  }

  if (node.kind === "table") {
    const tb = node as TableNode;
    return (
      <div className="my-2 overflow-x-auto">
        <table
          className="w-full border-collapse"
          style={{ fontFamily: fontCss(tb.font), fontSize: tb.size }}
        >
          <tbody>
            {tb.rows.map((row, ri) => (
              <tr key={ri}>
                {row.map((cell, ci) => (
                  <td
                    key={ci}
                    className={[
                      "border border-[var(--cp-border-strong)] px-2.5 py-1.5 align-top",
                      tb.headerRow && ri === 0
                        ? "bg-[#faf3e3] font-semibold"
                        : "",
                    ].join(" ")}
                  >
                    <EditableHtml
                      value={cell}
                      resetKey={`${entryId}-${tb.id}-${ri}-${ci}`}
                      onFocus={onSelect}
                      onChange={(html) => {
                        const rows = tb.rows.map((r, i) =>
                          i === ri
                            ? r.map((c, j) => (j === ci ? html : c))
                            : r,
                        );
                        onChange({ rows } as Partial<PageNode>);
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (node.kind === "spacer") {
    // Trắng hẳn, không viền không nền. Khoảng trắng mà vẽ khung lên thì admin
    // không hình dung được trang thật trông ra sao. Muốn biết nó nằm đâu thì
    // rê chuột vào — vỏ khối bên ngoài đã tự hiện viền mờ.
    return <div style={{ height: node.heightPx }} />;
  }

  if (node.kind === "exercise") {
    return <div className="my-1">{renderInlineExercise(node.blockId)}</div>;
  }

  return null;
}

// ─────────────────────────────────────────────────────────────
// Những hàm thanh công cụ bên phải gọi tới
// ─────────────────────────────────────────────────────────────

/**
 * Báo cho React biết ô soạn thảo vừa bị sửa bằng lệnh của trình duyệt.
 *
 * Người dùng đổi phông bằng cách bấm vào ô chọn ở thanh bên phải, nghĩa là
 * lúc lệnh chạy thì con trỏ đã rời khỏi vùng gõ chữ. Trình duyệt vẫn sửa
 * đúng chỗ bôi đen, nhưng sự kiện "vừa gõ" thì không phải lúc nào cũng bắn
 * ra — mà React chỉ nghe theo sự kiện đó để cập nhật nội dung. Không có nó
 * thì thay đổi hiện trên màn hình nhưng không nằm trong thứ được đem đi lưu.
 *
 * Tự bắn ra một sự kiện y hệt để chắc chắn nội dung mới được ghi nhận.
 */
function notifyEdited() {
  const node = window.getSelection()?.anchorNode ?? null;
  const el =
    node?.nodeType === 1 ? (node as HTMLElement) : (node?.parentElement ?? null);
  const host = el?.closest('[contenteditable="true"]');
  host?.dispatchEvent(new Event("input", { bubbles: true }));
}

/** Lệnh định dạng theo TỪNG KÝ TỰ — đậm, nghiêng, gạch chân, màu. */
export function applyInline(
  command: "bold" | "italic" | "underline" | "strikeThrough" | "foreColor",
  value?: string,
) {
  // Bảo trình duyệt sinh ra thẻ span kèm style thay vì thẻ <font> đời cũ.
  // Bộ lọc HTML ở máy chủ chỉ chấp nhận span, nên thiếu dòng này là màu chữ
  // bị vứt đi lúc lưu mà không ai hiểu vì sao.
  document.execCommand("styleWithCSS", false, "true");
  document.execCommand(command, false, value);
  notifyEdited();
}

/** Đang có bôi đen chữ trong một ô soạn thảo hay không. */
export function hasTextSelection(): boolean {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
  const node = sel.anchorNode;
  const el =
    node?.nodeType === 1
      ? (node as HTMLElement)
      : (node?.parentElement ?? null);
  return !!el?.closest('[contenteditable="true"]');
}

/**
 * Bọc riêng phần chữ ĐANG BÔI ĐEN trong một thẻ span mang kiểu chỉ định.
 *
 * Dùng cho phông chữ và cỡ chữ. Không dùng execCommand được: lệnh fontSize
 * của trình duyệt chỉ nhận bảy nấc 1–7 chứ không nhận số điểm ảnh, còn lệnh
 * fontName thì tùy trình duyệt mà đẻ ra thẻ <font> đời cũ — thứ bộ lọc ở máy
 * chủ vứt đi.
 *
 * Cách làm: cắt lấy đúng đoạn đang chọn, bọc lại, rồi dán đè lên chỗ cũ.
 * Phần chữ KHÔNG được chọn không hề bị đụng tới.
 *
 * @returns false nếu không có gì đang được bôi đen
 */
export function applySpanStyle(css: string): boolean {
  if (!hasTextSelection()) return false;

  const sel = window.getSelection()!;
  const range = sel.getRangeAt(0);

  const holder = document.createElement("div");
  holder.appendChild(range.cloneContents());

  // Nháy kép trong tên phông sẽ phá vỡ thuộc tính style, đổi hết sang nháy đơn
  const safeCss = css.replace(/"/g, "'");

  document.execCommand("styleWithCSS", false, "true");
  document.execCommand(
    "insertHTML",
    false,
    `<span style="${safeCss}">${holder.innerHTML}</span>`,
  );
  notifyEdited();
  return true;
}

export function makeTextNode(): TextNode {
  return emptyTextNode();
}

export function makeImageNode(assetId: number): ImageNode {
  return {
    id: newNodeId(),
    kind: "image",
    assetId,
    widthPct: 60,
    align: "center",
  };
}

export function makeTableNode(rows: number, cols: number): TableNode {
  return {
    id: newNodeId(),
    kind: "table",
    rows: Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => ""),
    ),
    font: "sans",
    size: 16,
    headerRow: true,
  };
}

export function makeSpacerNode(heightPx = 40) {
  return { id: newNodeId(), kind: "spacer" as const, heightPx };
}

export function makeExerciseNode(blockId: number) {
  return { id: newNodeId(), kind: "exercise" as const, blockId };
}

export type { Align, FontKey };
