"use client";

// Nạp thư viện pdf.js và mở file PDF.
//
// pdf.js chỉ chạy được trong trình duyệt, không chạy được ở máy chủ. Vì vậy
// phải nạp bằng import động bên trong hàm, chứ không import ở đầu file —
// nếu import ở đầu file, Next.js sẽ cố nạp nó lúc dựng trang trên máy chủ
// và báo lỗi.
//
// Mỗi file PDF chỉ mở một lần rồi dùng lại, vì mở lại nghĩa là tải lại toàn
// bộ file từ máy chủ.

export interface PdfViewport {
  width: number;
  height: number;
}

export interface PdfPageProxy {
  getViewport(params: { scale: number }): PdfViewport;
  render(params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfViewport;
  }): { promise: Promise<void>; cancel(): void };
  cleanup(): void;
}

export interface PdfDocumentProxy {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPageProxy>;
  destroy(): Promise<void>;
}

type PdfJsModule = {
  GlobalWorkerOptions: { workerSrc: string };
  // Từ pdfjs-dist bản 6, getDocument không nhận đường dẫn dạng chuỗi nữa.
  // Bắt buộc phải bọc trong đối tượng: { url: "..." } hoặc { data: ... }.
  getDocument(src: { url: string } | { data: ArrayBuffer }): {
    promise: Promise<PdfDocumentProxy>;
  };
};

/**
 * pdf.js cần một file phụ gọi là "worker" để xử lý PDF ở luồng riêng, không
 * làm đơ giao diện. File này phải nằm trong thư mục public.
 *
 * Tên file thay đổi giữa các phiên bản pdfjs-dist, nên thay vì bắt đúng một
 * tên, ở đây thử lần lượt các tên có thể có. Cách này tránh được tình huống
 * nâng cấp thư viện xong cả trang PDF chết mà không rõ lý do.
 */
const WORKER_CANDIDATES = [
  "/pdf.worker.min.mjs",
  "/pdf.worker.mjs",
  "/pdf.worker.min.js",
  "/pdf.worker.js",
];

async function findWorkerUrl(): Promise<string> {
  for (const candidate of WORKER_CANDIDATES) {
    try {
      const res = await fetch(candidate, { method: "HEAD" });
      if (res.ok) return window.location.origin + candidate;
    } catch {
      // Thử tên tiếp theo
    }
  }

  throw new Error(
    "Không tìm thấy file worker của pdf.js trong thư mục public.\n\n" +
      "Cách sửa: mở thư mục node_modules/pdfjs-dist/build/, tìm file có tên " +
      "bắt đầu bằng pdf.worker, rồi chép file đó vào thư mục public của dự án.\n\n" +
      "Lệnh chép trên Windows:\n" +
      "Copy-Item node_modules\\pdfjs-dist\\build\\pdf.worker.min.mjs public\\",
  );
}

let modulePromise: Promise<PdfJsModule> | null = null;

/** Nạp pdf.js một lần duy nhất cho cả trang. */
async function getPdfJs(): Promise<PdfJsModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const pdfjs = (await import("pdfjs-dist")) as unknown as PdfJsModule;
      pdfjs.GlobalWorkerOptions.workerSrc = await findWorkerUrl();
      return pdfjs;
    })();

    // Thất bại thì xóa đi để lần sau còn thử lại được, thay vì kẹt vĩnh viễn
    modulePromise.catch(() => {
      modulePromise = null;
    });
  }
  return modulePromise;
}

const documentCache = new Map<string, Promise<PdfDocumentProxy>>();

/** Mở một file PDF theo đường dẫn. Gọi lại cùng đường dẫn sẽ dùng lại bản đã mở. */
export function loadPdfDocument(url: string): Promise<PdfDocumentProxy> {
  const cached = documentCache.get(url);
  if (cached) return cached;

  const promise = (async () => {
    const pdfjs = await getPdfJs();
    return pdfjs.getDocument({ url }).promise;
  })();

  documentCache.set(url, promise);
  promise.catch(() => documentCache.delete(url));

  return promise;
}

/** Mở một file PDF người dùng vừa chọn từ máy tính, chưa tải lên máy chủ. */
export async function loadPdfFromFile(file: File): Promise<PdfDocumentProxy> {
  const pdfjs = await getPdfJs();
  const data = await file.arrayBuffer();
  return pdfjs.getDocument({ data }).promise;
}

/**
 * Vẽ một trang ra ảnh PNG.
 * Dùng để tạo ảnh bìa từ trang đầu tiên của giáo trình.
 */
export async function renderPageToBlob(
  page: PdfPageProxy,
  targetWidth: number,
): Promise<Blob | null> {
  const base = page.getViewport({ scale: 1 });
  const scale = targetWidth / base.width;
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  await page.render({ canvasContext: ctx, viewport }).promise;

  return new Promise((resolve) =>
    canvas.toBlob((blob) => resolve(blob), "image/png"),
  );
}
