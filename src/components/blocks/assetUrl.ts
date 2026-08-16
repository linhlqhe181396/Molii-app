/**
 * Đường dẫn tải một file đính kèm theo mã của nó.
 *
 * Trình duyệt chỉ biết mã file (assetId) chứ không biết đường dẫn thật trên
 * ổ đĩa — và không nên biết. Đường dẫn này để máy chủ tra ra file tương ứng,
 * đồng thời kiểm tra người gọi đã đăng nhập chưa.
 */
export function fileUrlFromId(assetId: number): string {
  return `/api/assets/${assetId}`;
}
