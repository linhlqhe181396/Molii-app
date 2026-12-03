// Nội dung một trang giáo trình do admin tự soạn.
//
// MÔ HÌNH: một trang là một DANH SÁCH KHỐI xếp từ trên xuống, không phải một
// khối HTML khổng lồ.
//
// Vì sao chia thành khối thay vì để admin gõ tự do vào một vùng HTML lớn:
//
//   • Ô bài tập phải nằm lẫn trong nội dung. Là một khối thì nó có chỗ đứng
//     rõ ràng, kéo lên kéo xuống được, và không bao giờ bị người gõ chữ vô
//     tình xóa mất một nửa.
//   • Căn lề, cỡ chữ, phông chữ áp cho cả khối thì luôn đoán trước được kết
//     quả. Áp theo từng ký tự (kiểu Word) nghe thì tự do, nhưng nửa dòng một
//     cỡ chữ là chuyện xảy ra hằng ngày và không ai sửa nổi.
//   • Ảnh và bảng có thuộc tính riêng (bề rộng, số cột), nhét chúng vào một
//     chuỗi HTML là mất hết những thứ đó.
//
// Đậm, nghiêng, gạch chân và màu chữ VẪN áp theo từng ký tự — đó là những
// thứ giáo trình ngoại ngữ thật sự cần bôi lẻ trong câu.

import { z } from "zod";

export const FONTS = [
  {
    key: "sans",
    label: "Không chân",
    css: '"Be Vietnam Pro", system-ui, sans-serif',
  },
  {
    key: "serif",
    label: "Times New Roman",
    css: '"Times New Roman", Times, Georgia, serif',
  },
  {
    key: "han",
    label: "Kaiti (chữ Hán)",
    // Kaiti là phông chữ Hán viết tay kiểu khải thư, chuẩn của sách dạy tiếng
    // Trung. Mỗi hệ điều hành gọi nó một tên khác nhau nên phải liệt kê hết:
    // KaiTi/SimKai trên Windows, STKaiti trên macOS, UKai trên Linux. Máy nào
    // không có cái nào trong số đó thì rơi xuống phông chữ Hán mặc định của
    // máy — chữ vẫn đọc được, chỉ khác nét.
    css: '"KaiTi", "STKaiti", "Kaiti SC", "SimKai", "楷体", "AR PL UKai CN", "Noto Sans SC", serif',
  },
  {
    key: "mono",
    label: "Đều nét",
    css: 'ui-monospace, "Courier New", monospace',
  },
] as const;

export type FontKey = (typeof FONTS)[number]["key"];

export function fontCss(key: string): string {
  return (FONTS.find((f) => f.key === key) ?? FONTS[0]).css;
}

export const FONT_SIZES = [14, 16, 18, 20, 24, 28, 32, 40] as const;

export type Align = "left" | "center" | "right" | "justify";

// ─────────────────────────────────────────────────────────────
// Các loại khối
// ─────────────────────────────────────────────────────────────

export interface TextNode {
  id: string;
  kind: "text";
  /** HTML rút gọn: chỉ đậm/nghiêng/gạch chân/màu và xuống dòng */
  html: string;
  font: FontKey;
  size: number;
  align: Align;
  /** Khoảng cách dòng, nhân với cỡ chữ */
  lineHeight?: number;
  /** Màu nền của cả khối. Bỏ trống = trong suốt. */
  bg?: string;
  /** Bề rộng theo phần trăm bề rộng trang. Bỏ trống = kín trang. */
  widthPct?: number;
  /** Đẩy khối sang phải bao nhiêu phần trăm bề rộng trang. */
  offsetPct?: number;
  /** Chiều cao admin tự kéo. Bỏ trống = cao bao nhiêu tùy nội dung. */
  heightPx?: number | null;
}

export interface ImageNode {
  id: string;
  kind: "image";
  assetId: number;
  /** Bề rộng theo phần trăm bề rộng trang */
  widthPct: number;
  align: Align;
  caption?: string;
}

export interface TableNode {
  id: string;
  kind: "table";
  /** rows[hàng][cột] — mỗi ô là HTML rút gọn như khối chữ */
  rows: string[][];
  font: FontKey;
  size: number;
  /** Hàng đầu là hàng tiêu đề */
  headerRow: boolean;
  /** Bề rộng theo phần trăm bề rộng trang. Bỏ trống = kín trang. */
  widthPct?: number;
  /** Đẩy bảng sang phải bao nhiêu phần trăm bề rộng trang. */
  offsetPct?: number;
  /** Chiều cao admin tự kéo. Bỏ trống = cao bao nhiêu tùy nội dung. */
  heightPx?: number | null;
}

export interface ExerciseNode {
  id: string;
  kind: "exercise";
  /** Trỏ tới một ô bài tập có placement = 'chen' */
  blockId: number;
}

export interface SpacerNode {
  id: string;
  kind: "spacer";
  heightPx: number;
}

/**
 * Một vệt màu vẽ tự do trên trang.
 *
 * Không phải một khối trong dòng chảy nội dung mà là một dải nổi lên trên,
 * định vị bằng toạ độ — giống hệt vệt bôi của học viên. Dùng để admin đánh
 * dấu, khoanh vùng, tô nền cho một chỗ bất kỳ mà không phải dựng thêm khối.
 *
 * Ngang theo phần trăm bề rộng trang, dọc theo điểm ảnh — cùng lý do với ô
 * đè: trang dài ra được nên phần trăm chiều dọc là con số vô nghĩa.
 */
export interface PageMark {
  id: string;
  xPct: number;
  yPx: number;
  widthPct: number;
  heightPx: number;
  color: string;
}

export type PageNode =
  | TextNode
  | ImageNode
  | TableNode
  | ExerciseNode
  | SpacerNode;

export interface PageContent {
  nodes: PageNode[];
  /** Các vệt màu vẽ tự do. Không có cũng không sao — trang cũ không có mục này. */
  marks?: PageMark[];
}

/** Bảng màu bôi. Ít lựa chọn thì chọn nhanh hơn. */
export const MARK_COLORS = [
  { value: "#ffe680", label: "Vàng" },
  { value: "#b9f0c2", label: "Xanh lá" },
  { value: "#bcdcff", label: "Xanh dương" },
  { value: "#ffc9d8", label: "Hồng" },
  { value: "#e2ccff", label: "Tím" },
  { value: "#ffd9b0", label: "Cam" },
] as const;

/** Độ dày mặc định của một vệt bôi, tính bằng điểm ảnh. */
export const MARK_THICKNESS_PX = 24;

/** Khoảng chỉnh độ dày cho phép: mảnh như bút gạch chân → dày như một khối. */
export const MIN_MARK_THICKNESS_PX = 6;
export const MAX_MARK_THICKNESS_PX = 200;

/** Kéo ngắn hơn mức này thì coi như bấm nhầm, không lưu. */
export const MIN_MARK_WIDTH_PCT = 1.5;

// ─────────────────────────────────────────────────────────────
// Kiểm tra dữ liệu gửi lên
// ─────────────────────────────────────────────────────────────

const AlignSchema = z.enum(["left", "center", "right", "justify"]);
const FontSchema = z.enum(["sans", "serif", "han", "mono"]);

const NodeSchema = z.discriminatedUnion("kind", [
  z.object({
    id: z.string().min(1).max(50),
    kind: z.literal("text"),
    html: z.string().max(200_000),
    font: FontSchema,
    size: z.number().int().min(10).max(96),
    align: AlignSchema,
    lineHeight: z.number().min(1).max(3).optional(),
    bg: z.string().max(30).optional(),
    widthPct: z.number().min(5).max(100).optional(),
    offsetPct: z.number().min(0).max(95).optional(),
    heightPx: z.number().int().min(30).max(6000).nullable().optional(),
  }),
  z.object({
    id: z.string().min(1).max(50),
    kind: z.literal("image"),
    assetId: z.number().int().positive(),
    widthPct: z.number().min(5).max(100),
    align: AlignSchema,
    caption: z.string().max(500).optional(),
  }),
  z.object({
    id: z.string().min(1).max(50),
    kind: z.literal("table"),
    rows: z.array(z.array(z.string().max(20_000)).max(12)).max(200),
    font: FontSchema,
    size: z.number().int().min(10).max(96),
    headerRow: z.boolean(),
    widthPct: z.number().min(5).max(100).optional(),
    offsetPct: z.number().min(0).max(95).optional(),
    heightPx: z.number().int().min(30).max(6000).nullable().optional(),
  }),
  z.object({
    id: z.string().min(1).max(50),
    kind: z.literal("exercise"),
    blockId: z.number().int().positive(),
  }),
  z.object({
    id: z.string().min(1).max(50),
    kind: z.literal("spacer"),
    heightPx: z.number().int().min(4).max(2000),
  }),
]);

const MarkSchema = z.object({
  id: z.string().min(1).max(50),
  xPct: z.number().min(0).max(100),
  yPx: z.number().int().min(0).max(50_000),
  widthPct: z.number().min(0).max(100),
  heightPx: z.number().int().min(2).max(2000),
  color: z.string().max(30),
});

export const PageContentSchema = z.object({
  nodes: z.array(NodeSchema).max(500),
  marks: z.array(MarkSchema).max(500).optional(),
});

// ─────────────────────────────────────────────────────────────
// Làm sạch HTML
// ─────────────────────────────────────────────────────────────

/**
 * Giữ lại đúng những thẻ định dạng cần thiết, vứt mọi thứ còn lại.
 *
 * Chạy Ở MÁY CHỦ trước khi ghi xuống cơ sở dữ liệu, chứ không chỉ ở trình
 * duyệt. Người soạn là quản trị viên nên nguy cơ thấp, nhưng "người mình tin"
 * không phải là một lớp bảo vệ — chỉ cần một tài khoản quản trị bị lộ mật
 * khẩu là đoạn mã lạ chèn vào đây sẽ chạy trên máy của mọi học viên.
 *
 * Cách làm: danh sách CHO PHÉP, không phải danh sách cấm. Thẻ nào không có
 * tên trong danh sách thì bỏ thẻ đi và giữ lại chữ bên trong.
 */
const ALLOWED_TAGS = new Set([
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "strike",
  "sub",
  "sup",
  "br",
  "span",
]);

/** Thẻ chỉ có tác dụng ngắt dòng — đổi thành <br> thay vì vứt đi. */
const LINE_TAGS = new Set(["div", "p"]);

/**
 * Những kiểu trình bày được phép giữ lại.
 *
 * ĐÂY LÀ CHỖ ĐÃ TỪNG LÀM MẤT ĐỊNH DẠNG. Bản trước chỉ chấp nhận màu viết
 * dạng #rrggbb, trong khi trình duyệt luôn sinh ra `rgb(194, 80, 13)`. Mọi
 * màu chữ vì vậy bị vứt đi ngay lúc lưu, và mở lại thì chỉ còn chữ trơn.
 *
 * Bài học: bộ lọc phải nhận ĐÚNG NHỮNG GÌ TRÌNH DUYỆT SINH RA, không phải
 * những gì mình nghĩ nó nên sinh ra.
 */
const COLOR = String.raw`(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|[a-zA-Z]{3,20})`;

const SAFE_STYLE = new RegExp(
  "^(" +
    [
      `color:\\s*${COLOR}`,
      `background-color:\\s*${COLOR}`,
      String.raw`font-weight:\s*(bold|bolder|normal|[1-9]00)`,
      String.raw`font-style:\s*(italic|normal|oblique)`,
      String.raw`text-decoration(-line)?:\s*[a-z\s-]+`,
      String.raw`font-size:\s*\d{1,3}(\.\d+)?(px|pt|em|rem|%)`,
      // Tên phông có thể chứa chữ Hán, dấu tiếng Việt, dấu phẩy, nháy đơn.
      // Nháy KÉP bị cấm: chính thuộc tính style được bọc trong nháy kép, một
      // nháy kép lọt vào là thoát ra ngoài thuộc tính.
      String.raw`font-family:\s*[^";{}<>]+`,
      String.raw`vertical-align:\s*[a-z-]+`,
    ].join("|") +
    ")$",
);

/** Đọc thuộc tính style dù nó dùng nháy kép, nháy đơn hay không nháy. */
function readStyle(attrs: string): string | null {
  const m =
    /style\s*=\s*"([^"]*)"/i.exec(attrs) ??
    /style\s*=\s*'([^']*)'/i.exec(attrs) ??
    /style\s*=\s*([^\s>]+)/i.exec(attrs);
  return m ? m[1] : null;
}

/**
 * Trả các thực thể HTML trong thuộc tính về ký tự thật.
 *
 * CHỖ NÀY LÀM MẤT PHÔNG CHỮ. Đổi phông cho một đoạn chữ Hán thì trình duyệt
 * ghi ra `font-family: KaiTi, &quot;Kaiti SC&quot;, serif` — tên phông có dấu
 * cách bắt buộc phải bọc nháy, và nháy kép nằm trong thuộc tính thì được viết
 * thành &quot;. Bộ lọc bản trước cắt chuỗi style theo dấu chấm phẩy, mà trong
 * &quot; CÓ một dấu chấm phẩy, nên khai báo phông bị xé làm ba mảnh vụn,
 * không mảnh nào hợp lệ, và cả dòng phông chữ bị vứt đi. Admin lưu xong mở
 * lại thấy chữ trở về phông cũ mà không hiểu vì sao.
 */
function decodeEntities(s: string): string {
  return s
    .replace(/&quot;|&#0*34;|&#x0*22;/gi, '"')
    .replace(/&apos;|&#0*39;|&#x0*27;/gi, "'")
    .replace(/&amp;/gi, "&");
}

/**
 * Cắt chuỗi style thành từng khai báo.
 *
 * Không dùng split(";") được: dấu chấm phẩy có thể nằm bên trong tên phông
 * đặt trong nháy. Đi từng ký tự và nhớ đang ở trong nháy hay không.
 */
function splitDeclarations(css: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;

  for (const ch of css) {
    if (quote) {
      if (ch === quote) quote = null;
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === ";") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);

  return out.map((d) => d.trim()).filter(Boolean);
}

function keepStyle(attrs: string): string {
  const raw = readStyle(attrs);
  if (!raw) return "";
  const kept = splitDeclarations(decodeEntities(raw))
    // Đổi nháy kép sang nháy đơn TRƯỚC khi kiểm tra: chuỗi này sắp được đặt
    // vào style="…", một nháy kép lọt vào là thoát ra ngoài thuộc tính.
    .map((d) => d.replace(/"/g, "'"))
    .filter((d) => SAFE_STYLE.test(d));
  return kept.length > 0 ? ` style="${kept.join(";")}"` : "";
}

/** Đọc một thuộc tính đơn giản của thẻ <font> đời cũ. */
function attr(attrs: string, name: string): string | null {
  const m =
    new RegExp(`${name}\\s*=\\s*"([^"]*)"`, "i").exec(attrs) ??
    new RegExp(`${name}\\s*=\\s*'([^']*)'`, "i").exec(attrs);
  return m ? decodeEntities(m[1]).replace(/"/g, "'") : null;
}

export function sanitizeInlineHtml(input: string): string {
  if (!input) return "";

  // Bỏ hẳn nội dung của những thẻ nguy hiểm, không chỉ bỏ thẻ
  let s = input.replace(
    /<(script|style|iframe|object|embed|link|meta)[\s\S]*?<\/\1\s*>/gi,
    "",
  );
  s = s.replace(/<(script|style|iframe|object|embed|link|meta)[^>]*\/?>/gi, "");

  s = s.replace(
    /<\s*(\/?)\s*([a-zA-Z0-9-]+)((?:\s+[^>]*)?)\/?>/g,
    (_all, closing: string, rawName: string, rawAttrs: string) => {
      const name = rawName.toLowerCase();

      // <div> và <p> chỉ để ngắt dòng. Vứt thẳng thì mọi dòng dính vào nhau.
      if (LINE_TAGS.has(name)) return closing ? "<br>" : "";

      // <font> là kiểu cũ mà vài trình duyệt vẫn sinh ra cho lệnh đổi màu.
      // Đổi sang <span> tương đương thay vì vứt đi — vứt đi là mất định dạng.
      if (name === "font") {
        if (closing) return "</span>";
        const parts: string[] = [];
        const color = attr(rawAttrs, "color");
        const face = attr(rawAttrs, "face");
        if (color) parts.push(`color: ${color}`);
        if (face) parts.push(`font-family: ${face.replace(/"/g, "'")}`);
        return parts.length > 0
          ? `<span style="${parts.join(";")}">`
          : "<span>";
      }

      if (!ALLOWED_TAGS.has(name)) return "";
      if (closing) return `</${name}>`;
      if (name === "br") return "<br>";
      if (name === "span") return `<span${keepStyle(rawAttrs)}>`;

      return `<${name}>`;
    },
  );

  return s;
}

/** Làm sạch cả trang. Gọi ở máy chủ ngay trước khi ghi. */
export function sanitizePage(content: PageContent): PageContent {
  return {
    marks: content.marks,
    nodes: content.nodes.map((n) => {
      if (n.kind === "text") {
        return { ...n, html: sanitizeInlineHtml(n.html) };
      }
      if (n.kind === "table") {
        return {
          ...n,
          rows: n.rows.map((r) => r.map((c) => sanitizeInlineHtml(c))),
        };
      }
      return n;
    }),
  };
}

// ─────────────────────────────────────────────────────────────
// Tiện ích
// ─────────────────────────────────────────────────────────────

export const EMPTY_PAGE: PageContent = { nodes: [] };

export function newNodeId(): string {
  // Không dùng crypto.randomUUID: mã này chạy cả ở trình duyệt cũ lẫn máy chủ,
  // mà ở đây chỉ cần một chuỗi không trùng trong phạm vi một trang.
  return `n${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function newMark(
  xPct: number,
  yPx: number,
  widthPct: number,
  color: string,
  heightPx: number = MARK_THICKNESS_PX,
): PageMark {
  return {
    id: newNodeId(),
    xPct,
    yPx,
    widthPct,
    heightPx,
    color,
  };
}

export function emptyTextNode(): TextNode {
  return {
    id: newNodeId(),
    kind: "text",
    html: "",
    font: "sans",
    size: 18,
    align: "left",
    lineHeight: 1.7,
  };
}

/**
 * Đọc nội dung trang từ chuỗi trong cơ sở dữ liệu.
 *
 * CHỊU LỖI THEO TỪNG KHỐI, không vứt cả trang.
 *
 * Bản trước làm đúng một phép kiểm tra cho cả trang: sai một chỗ là trả về
 * trang trắng. Hậu quả là admin soạn cả buổi, lưu xong mở lại thấy trắng
 * tinh, mà không có một dòng nào nói vì sao. Một khối hỏng thì mất một khối —
 * không được phép mất cả trang.
 *
 * Khối nào không qua được kiểm tra thì ghi ra cửa sổ chạy máy chủ kèm lý do,
 * để lần sau còn lần ra được.
 */
export function parsePage(raw: string | null | undefined): PageContent {
  if (!raw) return EMPTY_PAGE;

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    console.error("[trang] nội dung không phải JSON hợp lệ:", e);
    return EMPTY_PAGE;
  }

  const whole = PageContentSchema.safeParse(data);
  if (whole.success) return whole.data;

  // Cứu từng khối một
  const rawNodes = (data as { nodes?: unknown })?.nodes;
  if (!Array.isArray(rawNodes)) {
    console.error("[trang] không tìm thấy danh sách khối trong nội dung");
    return EMPTY_PAGE;
  }

  const kept: PageNode[] = [];
  for (const n of rawNodes) {
    const one = NodeSchema.safeParse(n);
    if (one.success) {
      kept.push(one.data as PageNode);
    } else {
      console.error(
        "[trang] bỏ một khối hỏng:",
        JSON.stringify(n)?.slice(0, 300),
        "—",
        one.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      );
    }
  }

  const rawMarks = (data as { marks?: unknown })?.marks;
  const marks = Array.isArray(rawMarks)
    ? rawMarks
        .map((m) => MarkSchema.safeParse(m))
        .filter((r) => r.success)
        .map((r) => r.data)
    : undefined;

  console.warn(
    `[trang] giữ lại ${kept.length}/${rawNodes.length} khối sau khi bỏ khối hỏng`,
  );
  return { nodes: kept, marks };
}

/** Mã các ô bài tập đang được chèn trong trang. */
export function exerciseIdsIn(content: PageContent): number[] {
  return content.nodes
    .filter((n): n is ExerciseNode => n.kind === "exercise")
    .map((n) => n.blockId);
}
