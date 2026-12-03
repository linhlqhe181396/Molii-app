"use client";

// Giao diện LÀM BÀI của học viên cho 8 loại ô bài tập.
//
// Khác với trình soạn của admin ở hai điểm cốt lõi:
//   - Không bao giờ nhận đáp án. Dữ liệu vào đây chỉ có đề bài.
//   - Sau khi chấm, nhận thêm mảng perQuestion (đúng/sai từng câu) do máy
//     chủ trả về, để tô xanh đỏ.

import AudioPlayer from "../media/AudioPlayer";
import PlayButton from "../media/PlayButton";
import ImageZoom from "../media/ImageZoom";
import Recorder from "../media/Recorder";
import { HuyDiem, useChamPhatAm } from "../media/DiemPhatAm";
import { fileUrlFromId } from "./assetUrl";
import type {
  BlockAnswers,
  BlockContent,
  BlockType,
  Type1Content,
  Type1Item,
  Type2Content,
  Type3Content,
  Type4Content,
  Type5Content,
  Type6Content,
  Type7Content,
  Type8Content,
} from "@/lib/types";

export interface ViewProps {
  content: BlockContent;
  answers: BlockAnswers;
  onChange: (answers: BlockAnswers) => void;
  /** Có giá trị sau khi đã chấm: đúng/sai từng câu */
  perQuestion: boolean[] | null;
  /** Đã chấm rồi thì khóa lại, phải bấm Làm lại mới sửa được */
  locked: boolean;
}

function letterFor(index: number): string {
  return String.fromCharCode(65 + index);
}

/** Viền màu theo kết quả chấm. */
function markClass(perQuestion: boolean[] | null, i: number): string {
  if (!perQuestion) return "";
  return perQuestion[i]
    ? "border-[var(--cp-success)] bg-[var(--cp-success-soft)]"
    : "border-[var(--cp-danger)] bg-[var(--cp-danger-soft)]";
}

function Mark({ ok }: { ok: boolean }) {
  return (
    <span
      className={[
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white",
        ok ? "bg-[var(--cp-success)]" : "bg-[var(--cp-danger)]",
      ].join(" ")}
    >
      {ok ? "✓" : "✕"}
    </span>
  );
}

function Prompt({ text }: { text?: string }) {
  if (!text) return null;
  return <h4 className="mb-3 text-[0.95rem] font-semibold">{text}</h4>;
}

function QuestionNum({ n }: { n: number }) {
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f6ecd6] text-xs font-semibold text-[var(--cp-text-muted)]">
      {n}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 1 — Nghe và nhắc lại (không chấm điểm)
// ─────────────────────────────────────────────────────────────

export function Type1View({ content }: ViewProps) {
  const c = content as Type1Content;
  const items = c.items ?? [];

  return (
    <>
      <Prompt text={c.prompt} />

      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
        {items.map((item, i) => (
          <TheNhacLai key={i} item={item} so={i + 1} />
        ))}
      </div>

      <p className="mt-3 rounded-lg bg-[var(--cp-warn-soft)] px-3 py-2 text-xs leading-relaxed text-[var(--cp-warn)]">
        Nghe mẫu, bấm ghi âm rồi bấm lần nữa để dừng — điểm phát âm hiện ở góc
        trên mỗi thẻ. Điểm này chỉ để tự soi, <b>không tính vào kết quả học
        tập</b> và không được lưu lại. Bản ghi cũng không lưu: chấm xong là xoá.
      </p>
    </>
  );
}

/**
 * Một mục của dạng "Nghe và nhắc lại".
 *
 * Tách thành thành phần riêng vì mỗi mục có điểm riêng — để chung một chỗ
 * thì ghi âm ở mục 3 sẽ làm điểm ở mục 1 nhấp nháy theo.
 */
function TheNhacLai({ item, so }: { item: Type1Item; so: number }) {
  const { diem, dangCham, loi, cham } = useChamPhatAm(
    item.text,
    item.audioAssetId,
  );

  return (
    <div className="cp-card p-3">
      <div className="mb-2 flex items-center gap-2">
        <QuestionNum n={so} />
        {item.text && (
          <span className="cn truncate text-base font-medium">
            {item.text}
          </span>
        )}
        {/* Điểm nằm ở góc trên bên phải, cách xa nút ghi âm: bấm xong mắt
            nhìn lên đúng một chỗ cố định, không phải đi tìm. */}
        <span className="ml-auto">
          <HuyDiem diem={diem} dangCham={dangCham} loi={loi} />
        </span>
      </div>

      {item.imageAssetId && (
        <ImageZoom
          src={fileUrlFromId(item.imageAssetId)}
          alt={item.text}
          className="mb-2"
        />
      )}

      {/* Dạng này chỉ cần nghe rồi nhắc lại, nên một nút phát là đủ.
          Thanh chạy, tua ±5 giây, tốc độ và âm lượng chiếm chỗ hơn cả
          nội dung thẻ mà gần như không ai dùng tới với đoạn âm thanh
          dài vài giây. */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {item.audioAssetId && (
          <PlayButton src={fileUrlFromId(item.audioAssetId)} />
        )}
        <Recorder compact onRecorded={cham} />
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 2 — Nghe và viết lại phiên âm (loại DUY NHẤT gõ chữ)
// ─────────────────────────────────────────────────────────────

export function Type2View({
  content,
  answers,
  onChange,
  perQuestion,
  locked,
}: ViewProps) {
  const c = content as Type2Content;
  const items = c.items ?? [];
  const values = answers as string[];

  return (
    <>
      <Prompt text={c.prompt} />

      {c.audioAssetId && (
        <AudioPlayer src={fileUrlFromId(c.audioAssetId)} className="mb-4" />
      )}

      <div className="flex flex-col gap-2">
        {items.map((item, i) => (
          <div
            key={i}
            className={[
              "flex items-center gap-2 rounded-lg border px-3 py-2",
              perQuestion
                ? markClass(perQuestion, i)
                : "border-[var(--cp-border)] bg-white",
            ].join(" ")}
          >
            <QuestionNum n={i + 1} />

            {item.hintBefore && (
              <span className="cn shrink-0 text-sm text-[var(--cp-text-muted)]">
                {item.hintBefore}
              </span>
            )}

            <input
              className="cp-input pinyin min-w-0 flex-1 !py-1.5"
              value={values[i] ?? ""}
              placeholder="nhập phiên âm…"
              disabled={locked}
              onChange={(e) => {
                const next = [...values];
                next[i] = e.target.value;
                onChange(next);
              }}
            />

            {item.hintAfter && (
              <span className="cn shrink-0 text-sm text-[var(--cp-text-muted)]">
                {item.hintAfter}
              </span>
            )}

            {perQuestion && <Mark ok={perQuestion[i]} />}
          </div>
        ))}
      </div>

    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 3 — Chọn ảnh phù hợp với hội thoại (không audio)
// ─────────────────────────────────────────────────────────────

export function Type3View({
  content,
  answers,
  onChange,
  perQuestion,
  locked,
}: ViewProps) {
  const c = content as Type3Content;
  const images = c.images ?? [];
  const dialogs = c.dialogs ?? [];
  const values = answers as string[];

  return (
    <>
      <Prompt text={c.prompt} />

      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        {images.map((img, i) => (
          <div
            key={i}
            className={[
              "rounded-lg border p-2",
              perQuestion
                ? markClass(perQuestion, i)
                : "border-[var(--cp-border)] bg-white",
            ].join(" ")}
          >
            <div className="mb-1.5 flex items-center justify-between">
              <QuestionNum n={i + 1} />
              {perQuestion && <Mark ok={perQuestion[i]} />}
            </div>

            {img.assetId && (
              <ImageZoom
                src={fileUrlFromId(img.assetId)}
                alt={`Ảnh ${i + 1}`}
                className="mb-2"
              />
            )}

            <div className="flex flex-wrap gap-1">
              {dialogs.map((_, j) => {
                const label = letterFor(j);
                const chosen = values[i] === label;
                return (
                  <button
                    key={j}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      const next = [...values];
                      next[i] = chosen ? "" : label;
                      onChange(next);
                    }}
                    className={[
                      "h-7 w-7 rounded-md border text-xs font-semibold transition disabled:opacity-60",
                      chosen
                        ? "border-[var(--cp-primary)] bg-[var(--cp-primary)] text-white"
                        : "border-[var(--cp-border-strong)] bg-white hover:border-[var(--cp-primary)]",
                    ].join(" ")}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1.5">
        {dialogs.map((d, j) => (
          <div key={j} className="flex items-start gap-2">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--cp-primary-soft)] text-[11px] font-semibold text-[var(--cp-primary)]">
              {letterFor(j)}
            </span>
            <span className="cn text-sm">{d.text}</span>
          </div>
        ))}
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 4, 5, 7 — chọn 1 trong N lựa chọn
// ─────────────────────────────────────────────────────────────

function ChoiceView({
  content,
  answers,
  onChange,
  perQuestion,
  locked,
  withAudio,
}: ViewProps & { withAudio: boolean }) {
  const c = content as Type4Content | Type5Content | Type7Content;
  const questions = c.questions ?? [];
  const values = answers as number[];

  return (
    <>
      <Prompt text={c.prompt} />

      {withAudio && (c as Type4Content).audioAssetId && (
        <AudioPlayer
          src={fileUrlFromId((c as Type4Content).audioAssetId!)}
          className="mb-4"
        />
      )}

      <div className="flex flex-col gap-2.5">
        {questions.map((q, i) => (
          <div
            key={i}
            className={[
              "rounded-lg border p-3",
              perQuestion
                ? markClass(perQuestion, i)
                : "border-[var(--cp-border)] bg-white",
            ].join(" ")}
          >
            <div className="mb-2 flex items-center gap-2">
              <QuestionNum n={i + 1} />
              {q.text && <span className="cn text-sm">{q.text}</span>}
              <span className="flex-1" />
              {perQuestion && <Mark ok={perQuestion[i]} />}
            </div>

            <div className="flex flex-wrap gap-2">
              {(q.options ?? []).map((opt, o) => {
                const chosen = values[i] === o;
                return (
                  <button
                    key={o}
                    type="button"
                    disabled={locked}
                    onClick={() => {
                      const next = [...values];
                      // Bấm lại lựa chọn đang chọn thì bỏ chọn
                      next[i] = chosen ? -1 : o;
                      onChange(next);
                    }}
                    className={[
                      "flex min-w-[140px] flex-1 items-center gap-2 rounded-lg border px-3 py-2 text-left transition disabled:opacity-60",
                      chosen
                        ? "border-[var(--cp-primary)] bg-[var(--cp-primary-soft)]"
                        : "border-[var(--cp-border-strong)] bg-white hover:border-[var(--cp-primary)]",
                    ].join(" ")}
                  >
                    <span
                      className={[
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                        chosen
                          ? "bg-[var(--cp-primary)] text-white"
                          : "bg-[#f6ecd6] text-[var(--cp-text-muted)]",
                      ].join(" ")}
                    >
                      {letterFor(o)}
                    </span>
                    <span className="cn min-w-0 flex-1 text-sm">{opt}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

export function Type4View(props: ViewProps) {
  return <ChoiceView {...props} withAudio />;
}

export function Type5View(props: ViewProps) {
  return <ChoiceView {...props} withAudio={false} />;
}

export function Type7View(props: ViewProps) {
  return <ChoiceView {...props} withAudio />;
}

// ─────────────────────────────────────────────────────────────
// Loại 6 — Nghe và chọn ảnh phù hợp với hội thoại
// ─────────────────────────────────────────────────────────────

export function Type6View({
  content,
  answers,
  onChange,
  perQuestion,
  locked,
}: ViewProps) {
  const c = content as Type6Content;
  const images = c.images ?? [];
  const slotCount = c.slotCount ?? 0;
  const values = answers as string[];

  return (
    <>
      <Prompt text={c.prompt} />

      {c.audioAssetId && (
        <AudioPlayer src={fileUrlFromId(c.audioAssetId)} className="mb-4" />
      )}

      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        {images.map((img, j) => (
          <figure key={j}>
            {img.assetId && (
              <ImageZoom
                src={fileUrlFromId(img.assetId)}
                alt={`Ảnh ${letterFor(j)}`}
              />
            )}
            <figcaption className="mt-1 text-center text-xs font-semibold text-[var(--cp-text-muted)]">
              {letterFor(j)}
            </figcaption>
          </figure>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {Array.from({ length: slotCount }, (_, i) => (
          <div
            key={i}
            className={[
              "flex items-center gap-2 rounded-lg border px-3 py-2",
              perQuestion
                ? markClass(perQuestion, i)
                : "border-[var(--cp-border)] bg-white",
            ].join(" ")}
          >
            <QuestionNum n={i + 1} />
            <select
              className="cp-input !w-[110px] !py-1 text-sm"
              value={values[i] ?? ""}
              disabled={locked}
              onChange={(e) => {
                const next = [...values];
                next[i] = e.target.value;
                onChange(next);
              }}
            >
              <option value="">—</option>
              {images.map((_, j) => (
                <option key={j} value={letterFor(j)}>
                  {letterFor(j)}
                </option>
              ))}
            </select>
            {perQuestion && <Mark ok={perQuestion[i]} />}
          </div>
        ))}
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 8 — Nối câu / chọn từ điền vào chỗ trống
// ─────────────────────────────────────────────────────────────

export function Type8View({
  content,
  answers,
  onChange,
  perQuestion,
  locked,
}: ViewProps) {
  const c = content as Type8Content;
  const choices = c.choices ?? [];
  const questions = c.questions ?? [];
  const values = answers as string[];

  return (
    <>
      <Prompt text={c.prompt} />

      <div className="mb-4 rounded-lg bg-[#faf3e3] p-3">
        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]">
          Các lựa chọn
        </div>
        <div className="flex flex-col gap-1">
          {choices.map((ch, j) => (
            <div key={j} className="flex items-start gap-2">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--cp-primary-soft)] text-[11px] font-semibold text-[var(--cp-primary)]">
                {letterFor(j)}
              </span>
              <span className="cn text-sm">{ch.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {questions.map((q, i) => (
          <div
            key={i}
            className={[
              "flex items-center gap-2 rounded-lg border px-3 py-2",
              perQuestion
                ? markClass(perQuestion, i)
                : "border-[var(--cp-border)] bg-white",
            ].join(" ")}
          >
            <QuestionNum n={i + 1} />
            <span className="cn min-w-0 flex-1 text-sm">{q.text}</span>

            <select
              className="cp-input !w-[210px] !py-1 text-sm"
              value={values[i] ?? ""}
              disabled={locked}
              onChange={(e) => {
                const next = [...values];
                next[i] = e.target.value;
                onChange(next);
              }}
            >
              <option value="">— chọn —</option>
              {choices.map((ch, j) => (
                <option key={j} value={letterFor(j)}>
                  {letterFor(j)}
                  {ch.text ? ` — ${ch.text.slice(0, 30)}` : ""}
                </option>
              ))}
            </select>

            {perQuestion && <Mark ok={perQuestion[i]} />}
          </div>
        ))}
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Bộ chọn theo loại
// ─────────────────────────────────────────────────────────────

export function BlockViewBody({
  blockType,
  ...props
}: ViewProps & { blockType: BlockType }) {
  switch (blockType) {
    case 1:
      return <Type1View {...props} />;
    case 2:
      return <Type2View {...props} />;
    case 3:
      return <Type3View {...props} />;
    case 4:
      return <Type4View {...props} />;
    case 5:
      return <Type5View {...props} />;
    case 6:
      return <Type6View {...props} />;
    case 7:
      return <Type7View {...props} />;
    case 8:
      return <Type8View {...props} />;
    default:
      return null;
  }
}
