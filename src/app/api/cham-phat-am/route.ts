import { NextRequest, NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { resolveUploadPath } from "@/lib/upload";

export const runtime = "nodejs";

/**
 * Chuyển bản ghi âm của học viên sang dịch vụ chấm phát âm chạy tại máy.
 *
 * VÌ SAO PHẢI ĐI VÒNG QUA ĐÂY, KHÔNG GỌI THẲNG TỪ TRÌNH DUYỆT
 *
 * Dịch vụ Python chỉ nghe ở 127.0.0.1, nghĩa là chỉ máy chủ web gọi được.
 * Trình duyệt của học viên ở máy khác trong mạng thì không thấy nó. Đi vòng
 * qua đây còn thêm ba cái lợi: chặn được file quá lớn trước khi nó đi đâu,
 * bắt buộc phải đăng nhập mới chấm được, và khi nào đổi sang dịch vụ trả
 * tiền (Azure) thì chỉ sửa đúng file này.
 *
 * ĐÂY LÀ BẢN THỬ, và có một chỗ cố ý làm tạm: chữ mẫu do trình duyệt gửi
 * lên chứ không tra từ cơ sở dữ liệu. Nghĩa là về lý thuyết học viên sửa
 * được chữ mẫu để lấy điểm cao. Chấp nhận được lúc này vì loại bài "Nghe và
 * nhắc lại" KHÔNG tính điểm và điểm này KHÔNG được lưu ở đâu cả — nó chỉ
 * hiện trên màn hình để tự soi. Ngày nào điểm phát âm vào sổ thì phải đổi:
 * gửi lên mã ô bài tập và số thứ tự mục, rồi tra chữ mẫu ở máy chủ.
 */

const DIA_CHI = process.env.CHAM_PHAT_AM_URL ?? "http://127.0.0.1:8899";

/** 8 MB — một câu đọc dài nhất cũng chỉ vài trăm KB. */
const GIOI_HAN_BYTE = 8 * 1024 * 1024;

/**
 * Chờ tối đa hai phút.
 *
 * Bình thường một chữ chấm xong dưới một giây. Nhưng LƯỢT ĐẦU TIÊN sau khi
 * bật dịch vụ thì lâu hơn nhiều — máy còn phải dựng bộ giải mã âm thanh và
 * nạp nốt mấy phần thư viện nạp trễ. Đặt ngắn quá thì web bỏ cuộc đúng lúc
 * dịch vụ vừa chấm xong, và bên kia nổ ra lỗi "kết nối bị huỷ" trong khi
 * chẳng có gì hỏng cả. Thà chờ lâu một lượt còn hơn hỏng một cách khó hiểu.
 */
const CHO_TOI_DA_MS = 120_000;

function laChuHan(c: string): boolean {
  return c >= "一" && c <= "鿿";
}

export async function POST(request: NextRequest) {
  const user = await getApiUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
  }

  const chu = (request.nextUrl.searchParams.get("chu") ?? "").trim();
  if (chu && (chu.length > 30 || ![...chu].some(laChuHan))) {
    return NextResponse.json({ error: "Chữ mẫu không hợp lệ" }, { status: 400 });
  }

  // ── Tìm file GIỌNG MẪU của mục này ──
  //
  // Cách chấm hiện nay so bản ghi của học viên với chính file mẫu, nên phải
  // biết file ấy nằm đâu. Trình duyệt chỉ gửi lên MÃ file; đường dẫn thật
  // do máy chủ tra ra. Không bao giờ nhận đường dẫn từ trình duyệt — nhận
  // là mở toang cả ổ đĩa cho bất kỳ ai biết gõ "../../".
  const maAsset = Number(request.nextUrl.searchParams.get("asset"));
  if (!Number.isInteger(maAsset) || maAsset <= 0) {
    return NextResponse.json(
      { error: "Mục này chưa có file âm thanh mẫu nên không chấm được" },
      { status: 400 },
    );
  }

  const asset = await db.mediaAsset.findUnique({
    where: { id: maAsset },
    select: { filePath: true, kind: true },
  });
  if (!asset || asset.kind !== "audio") {
    return NextResponse.json(
      { error: "Không tìm thấy file âm thanh mẫu" },
      { status: 404 },
    );
  }

  const duongDanMau = resolveUploadPath(asset.filePath);
  if (!duongDanMau) {
    return NextResponse.json(
      { error: "Đường dẫn file mẫu không hợp lệ" },
      { status: 400 },
    );
  }

  const than = await request.arrayBuffer();
  if (than.byteLength === 0) {
    return NextResponse.json(
      { error: "Không nhận được bản ghi" },
      { status: 400 },
    );
  }
  if (than.byteLength > GIOI_HAN_BYTE) {
    return NextResponse.json(
      { error: "Bản ghi dài quá, thu ngắn lại" },
      { status: 413 },
    );
  }

  try {
    const res = await fetch(
      `${DIA_CHI}/cham?chu=${encodeURIComponent(chu)}` +
        `&mau=${encodeURIComponent(duongDanMau)}`,
      {
        method: "POST",
        body: than,
        headers: { "Content-Type": "application/octet-stream" },
        signal: AbortSignal.timeout(CHO_TOI_DA_MS),
      },
    );

    const data = await res.json().catch(() => null);
    if (!res.ok || !data) {
      return NextResponse.json(
        { error: data?.error ?? "Dịch vụ chấm trả về lỗi" },
        { status: 502 },
      );
    }

    return NextResponse.json(data);
  } catch (e) {
    // NÓI RA NGUYÊN NHÂN THẬT, đừng gộp mọi thứ vào một câu đoán.
    //
    // Bản trước câu nào hỏng cũng báo "chưa bật dịch vụ" — mà dịch vụ đang
    // chạy hẳn hoi thì câu đó dẫn người ta đi sai hướng, và lỗi thật thì
    // nằm im trong cửa sổ máy chủ chẳng ai nghĩ tới việc mở ra xem.
    const chi_tiet = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    console.error("[chấm phát âm] không gọi được dịch vụ:", chi_tiet, e);

    // ECONNREFUSED là dấu hiệu chắc chắn của "không có ai nghe ở cổng đó"
    const khong_ai_nghe = /ECONNREFUSED|ENOTFOUND|EHOSTUNREACH/i.test(chi_tiet);
    const het_gio = /timeout|abort/i.test(chi_tiet);

    return NextResponse.json(
      {
        error: khong_ai_nghe
          ? `Không có gì đang nghe ở ${DIA_CHI}. Mở cửa sổ dòng lệnh trong ` +
            "thư mục cham-phat-am rồi chạy: python dich_vu.py"
          : het_gio
            ? "Dịch vụ chấm chạy quá lâu không trả lời. Xem cửa sổ chạy " +
              "python dich_vu.py."
            : `Gọi dịch vụ chấm hỏng — ${chi_tiet}`,
      },
      { status: 503 },
    );
  }
}
