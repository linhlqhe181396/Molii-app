"use client";

// Trình soạn nội dung cho 8 loại ô bài tập.
//
// Mỗi trình soạn nhận vào đề bài + đáp án và gọi onChange mỗi khi có thay đổi.
// Việc lưu xuống máy chủ do thẻ bao ngoài (BlockCard) lo, không làm ở đây.
//
// Quy ước quan trọng: mảng đáp án LUÔN dài bằng mảng câu hỏi. Mỗi lần thêm
// hoặc bớt câu hỏi đều phải sửa mảng đáp án tương ứng, nếu không đáp án sẽ
// lệch chỗ và bài chấm sai hàng loạt.

import AssetPicker from "./AssetPicker";
import { fileUrlFromId } from "./assetUrl";
import type {
  BlockAnswerKey,
  BlockContent,
  BlockType,
  ChoiceQuestion,
  LabeledImage,
  LabeledText,
  Type1Content,
  Type2AnswerKey,
  Type2Content,
  Type3AnswerKey,
  Type3Content,
  Type4AnswerKey,
  Type4Content,
  Type5AnswerKey,
  Type5Content,
  Type6AnswerKey,
  Type6Content,
  Type7AnswerKey,
  Type7Content,
  Type8AnswerKey,
  Type8Content,
  Type9Content,
  Type10Content,
} from "@/lib/types";

export interface EditorProps {
  bookId: number;
  content: BlockContent;
  answerKey: BlockAnswerKey;
  onChange: (content: BlockContent, answerKey: BlockAnswerKey) => void;
}

/** A, B, C… theo vị trí. */
export function letterFor(index: number): string {
  return String.fromCharCode(65 + index);
}

// ─────────────────────────────────────────────────────────────
// Các mảnh giao diện dùng chung
// ─────────────────────────────────────────────────────────────

function Prompt({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <input
      className="cp-input mb-4 font-medium"
      value={value}
      placeholder="Nhập câu hỏi chung của ô bài tập…"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function AddButton({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-lg border border-dashed border-[var(--cp-border)] px-3 py-2 text-xs text-[var(--cp-text-muted)] transition hover:border-[var(--cp-primary)] hover:text-[var(--cp-primary)]"
    >
      + {children}
    </button>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Xóa"
      className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-sm text-[var(--cp-text-muted)] transition hover:bg-[var(--cp-danger-soft)] hover:text-[var(--cp-danger)]"
    >
      ×
    </button>
  );
}

function Num({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[#f6ecd6] text-[11px] font-semibold text-[var(--cp-text-muted)]">
      {children}
    </span>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--cp-text-muted)]">
      {children}
    </h4>
  );
}

/** Danh sách xổ xuống chọn đáp án theo nhãn A/B/C, hiện kèm nội dung. */
function LabelSelect({
  value,
  options,
  onChange,
  width = 190,
}: {
  value: string;
  options: { label: string; text: string }[];
  onChange: (v: string) => void;
  width?: number;
}) {
  // Chiều rộng cố định. Nếu để tự co giãn, thẻ select có width:100% sẽ
  // nuốt hết chỗ và bóp ô nhập câu hỏi bên cạnh còn vài điểm ảnh.
  return (
    <select
      className="cp-input !py-1 shrink-0 text-sm"
      style={{ width }}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">— chọn đáp án —</option>
      {options.map((o) => (
        <option key={o.label} value={o.label}>
          {o.label}
          {o.text ? ` — ${o.text.slice(0, 40)}` : ""}
        </option>
      ))}
    </select>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 1 — Nghe và nhắc lại (không chấm điểm)
// ─────────────────────────────────────────────────────────────

export function Type1Editor({ bookId, content, onChange }: EditorProps) {
  const c = content as Type1Content;
  const items = c.items ?? [];

  const set = (next: Partial<Type1Content>) =>
    onChange({ ...c, ...next }, null);

  return (
    <>
      <Prompt value={c.prompt ?? ""} onChange={(prompt) => set({ prompt })} />

      <div className="mb-3 rounded-lg bg-[var(--cp-warn-soft)] px-3 py-2 text-xs text-[var(--cp-warn)]">
        Loại này không chấm điểm. Học viên nghe rồi tự ghi âm đọc lại. Phần AI
        so sánh phát âm thuộc giai đoạn sau, hiện chưa hoạt động.
      </div>

      <div className="mb-3 grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-3">
        {items.map((item, i) => (
          <div key={i} className="cp-card p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <Num>{i + 1}</Num>
              <RemoveButton
                onClick={() =>
                  set({ items: items.filter((_, k) => k !== i) })
                }
              />
            </div>

            <AssetPicker
              bookId={bookId}
              kind="image"
              assetId={item.imageAssetId}
              placeholder="Hình minh họa"
              onChange={(imageAssetId) =>
                set({
                  items: items.map((x, k) =>
                    k === i ? { ...x, imageAssetId } : x,
                  ),
                })
              }
              className="mb-2"
            />

            <input
              className="cp-input cn mb-2 !py-1 text-sm"
              value={item.text ?? ""}
              placeholder="Chữ…"
              onChange={(e) =>
                set({
                  items: items.map((x, k) =>
                    k === i ? { ...x, text: e.target.value } : x,
                  ),
                })
              }
            />

            <AssetPicker
              bookId={bookId}
              kind="audio"
              assetId={item.audioAssetId}
              placeholder="File âm thanh mẫu"
              onChange={(audioAssetId) =>
                set({
                  items: items.map((x, k) =>
                    k === i ? { ...x, audioAssetId } : x,
                  ),
                })
              }
            />
          </div>
        ))}
      </div>

      <AddButton
        onClick={() =>
          set({
            items: [
              ...items,
              { imageAssetId: null, text: "", audioAssetId: null },
            ],
          })
        }
      >
        Thêm thẻ
      </AddButton>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 2 — Nghe và viết lại phiên âm (loại DUY NHẤT gõ chữ)
// ─────────────────────────────────────────────────────────────

export function Type2Editor({
  bookId,
  content,
  answerKey,
  onChange,
}: EditorProps) {
  const c = content as Type2Content;
  const k = (answerKey as Type2AnswerKey) ?? { answers: [] };
  const items = c.items ?? [];
  const answers = k.answers ?? [];

  const set = (nc: Partial<Type2Content>, na?: string[]) =>
    onChange({ ...c, ...nc }, { answers: na ?? answers });

  return (
    <>
      <Prompt value={c.prompt ?? ""} onChange={(prompt) => set({ prompt })} />

      <div className="mb-4">
        <SectionTitle>File âm thanh</SectionTitle>
        <AssetPicker
          bookId={bookId}
          kind="audio"
          assetId={c.audioAssetId}
          onChange={(audioAssetId) => set({ audioAssetId })}
        />
      </div>

      <SectionTitle>Các ô nhập</SectionTitle>

      <div className="mb-3 flex flex-col gap-2">
        {items.map((item, i) => (
          <div key={i} className="cp-card flex items-center gap-2 p-2.5">
            <Num>{i + 1}</Num>

            <input
              className="cp-input !py-1 !w-[110px] text-sm"
              value={item.hintBefore ?? ""}
              placeholder="gợi ý trước"
              onChange={(e) =>
                set({
                  items: items.map((x, j) =>
                    j === i ? { ...x, hintBefore: e.target.value } : x,
                  ),
                })
              }
            />

            <input
              className="cp-input pinyin !py-1 flex-1 text-sm"
              value={answers[i] ?? ""}
              placeholder="đáp án đúng, ví dụ: nǐ hǎo"
              onChange={(e) =>
                set(
                  {},
                  answers.map((x, j) => (j === i ? e.target.value : x)),
                )
              }
            />

            <input
              className="cp-input !py-1 !w-[110px] text-sm"
              value={item.hintAfter ?? ""}
              placeholder="gợi ý sau"
              onChange={(e) =>
                set({
                  items: items.map((x, j) =>
                    j === i ? { ...x, hintAfter: e.target.value } : x,
                  ),
                })
              }
            />

            <RemoveButton
              onClick={() =>
                set(
                  { items: items.filter((_, j) => j !== i) },
                  answers.filter((_, j) => j !== i),
                )
              }
            />
          </div>
        ))}
      </div>

      <AddButton
        onClick={() =>
          set({ items: [...items, { hintBefore: "", hintAfter: "" }] }, [
            ...answers,
            "",
          ])
        }
      >
        Thêm ô nhập
      </AddButton>

      <p className="mt-3 text-xs leading-relaxed text-[var(--cp-text-muted)]">
        Đáp án phải có dấu thanh. Khi chấm, hệ thống bỏ qua hoa/thường, khoảng
        trắng và dấu câu, nhưng dấu thanh thì bắt buộc đúng.
      </p>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 3 — Chọn ảnh phù hợp với hội thoại (không audio)
// Loại 6 — như trên nhưng có audio, và trả lời theo số thứ tự
// ─────────────────────────────────────────────────────────────

export function Type3Editor({
  bookId,
  content,
  answerKey,
  onChange,
}: EditorProps) {
  const c = content as Type3Content;
  const k = (answerKey as Type3AnswerKey) ?? { answers: [] };
  const images = c.images ?? [];
  const dialogs = c.dialogs ?? [];
  const answers = k.answers ?? [];

  const set = (nc: Partial<Type3Content>, na?: string[]) =>
    onChange({ ...c, ...nc }, { answers: na ?? answers });

  return (
    <>
      <Prompt value={c.prompt ?? ""} onChange={(prompt) => set({ prompt })} />

      <SectionTitle>Các ảnh</SectionTitle>
      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        {images.map((img, i) => (
          <div key={i} className="cp-card p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <Num>{i + 1}</Num>
              <RemoveButton
                onClick={() =>
                  set(
                    { images: images.filter((_, j) => j !== i) },
                    answers.filter((_, j) => j !== i),
                  )
                }
              />
            </div>
            <AssetPicker
              bookId={bookId}
              kind="image"
              assetId={img.assetId}
              onChange={(assetId) =>
                set({
                  images: images.map((x, j) =>
                    j === i ? { ...x, assetId } : x,
                  ),
                })
              }
            />
          </div>
        ))}
      </div>
      <div className="mb-5">
        <AddButton
          onClick={() =>
            set(
              {
                images: [
                  ...images,
                  { label: String(images.length + 1), assetId: null },
                ],
              },
              [...answers, ""],
            )
          }
        >
          Thêm ảnh
        </AddButton>
      </div>

      <SectionTitle>Các hội thoại</SectionTitle>
      <div className="mb-3 flex flex-col gap-2">
        {dialogs.map((d, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="mt-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--cp-primary-soft)] text-[11px] font-semibold text-[var(--cp-primary)]">
              {letterFor(i)}
            </span>
            <textarea
              className="cp-input cn min-h-[38px] min-w-0 flex-1 text-sm"
              rows={1}
              value={d.text ?? ""}
              placeholder="Nội dung hội thoại…"
              onChange={(e) =>
                set({
                  dialogs: dialogs.map((x, j) =>
                    j === i ? { ...x, text: e.target.value } : x,
                  ),
                })
              }
            />
            <RemoveButton
              onClick={() =>
                set({ dialogs: dialogs.filter((_, j) => j !== i) })
              }
            />
          </div>
        ))}
      </div>
      <div className="mb-5">
        <AddButton
          onClick={() =>
            set({
              dialogs: [
                ...dialogs,
                { label: letterFor(dialogs.length), text: "" },
              ],
            })
          }
        >
          Thêm hội thoại
        </AddButton>
      </div>

      <SectionTitle>Đáp án — hội thoại nào ứng với ảnh nào</SectionTitle>
      <div className="flex flex-wrap gap-3">
        {images.map((_, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-sm text-[var(--cp-text-muted)]">
              Ảnh {i + 1}
            </span>
            <LabelSelect
              value={answers[i] ?? ""}
              options={dialogs.map((d, j) => ({
                label: letterFor(j),
                text: d.text ?? "",
              }))}
              onChange={(v) =>
                set(
                  {},
                  images.map((_, j) => (j === i ? v : (answers[j] ?? ""))),
                )
              }
            />
          </div>
        ))}
      </div>
    </>
  );
}

export function Type6Editor({
  bookId,
  content,
  answerKey,
  onChange,
}: EditorProps) {
  const c = content as Type6Content;
  const k = (answerKey as Type6AnswerKey) ?? { answers: [] };
  const images = c.images ?? [];
  const slotCount = c.slotCount ?? 0;
  const answers = k.answers ?? [];

  const set = (nc: Partial<Type6Content>, na?: string[]) =>
    onChange({ ...c, ...nc }, { answers: na ?? answers });

  return (
    <>
      <Prompt value={c.prompt ?? ""} onChange={(prompt) => set({ prompt })} />

      <div className="mb-4">
        <SectionTitle>File âm thanh</SectionTitle>
        <AssetPicker
          bookId={bookId}
          kind="audio"
          assetId={c.audioAssetId}
          onChange={(audioAssetId) => set({ audioAssetId })}
        />
      </div>

      <SectionTitle>Các ảnh</SectionTitle>
      <div className="mb-4 grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        {images.map((img, i) => (
          <div key={i} className="cp-card p-2.5">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex h-5 w-5 items-center justify-center rounded bg-[var(--cp-primary-soft)] text-[11px] font-semibold text-[var(--cp-primary)]">
                {letterFor(i)}
              </span>
              <RemoveButton
                onClick={() =>
                  set({ images: images.filter((_, j) => j !== i) })
                }
              />
            </div>
            <AssetPicker
              bookId={bookId}
              kind="image"
              assetId={img.assetId}
              onChange={(assetId) =>
                set({
                  images: images.map((x, j) =>
                    j === i ? { ...x, assetId } : x,
                  ),
                })
              }
            />
          </div>
        ))}
      </div>
      <div className="mb-5">
        <AddButton
          onClick={() =>
            set({
              images: [
                ...images,
                { label: letterFor(images.length), assetId: null },
              ],
            })
          }
        >
          Thêm ảnh
        </AddButton>
      </div>

      <SectionTitle>Số câu trả lời và đáp án</SectionTitle>
      <div className="mb-3 flex items-center gap-2 text-sm">
        <span className="text-[var(--cp-text-muted)]">Số câu:</span>
        <input
          type="number"
          min={0}
          max={30}
          className="cp-input !w-20 !py-1"
          value={slotCount}
          onChange={(e) => {
            const n = Math.max(0, Math.min(30, Number(e.target.value) || 0));
            const next = Array.from({ length: n }, (_, i) => answers[i] ?? "");
            set({ slotCount: n }, next);
          }}
        />
      </div>

      <div className="flex flex-wrap gap-3">
        {Array.from({ length: slotCount }, (_, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="text-sm text-[var(--cp-text-muted)]">{i + 1}</span>
            <LabelSelect
              value={answers[i] ?? ""}
              options={images.map((_, j) => ({
                label: letterFor(j),
                text: "",
              }))}
              onChange={(v) =>
                set(
                  {},
                  Array.from({ length: slotCount }, (_, j) =>
                    j === i ? v : (answers[j] ?? ""),
                  ),
                )
              }
            />
          </div>
        ))}
      </div>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 4, 5, 7 — chọn 1 trong N lựa chọn
// ─────────────────────────────────────────────────────────────

function ChoiceQuestionsEditor({
  bookId,
  content,
  answerKey,
  onChange,
  optionCount,
  withAudio,
  showQuestionText,
}: EditorProps & {
  optionCount: number;
  withAudio: boolean;
  showQuestionText: boolean;
}) {
  const c = content as Type4Content | Type5Content | Type7Content;
  const k = (answerKey as Type4AnswerKey | Type5AnswerKey | Type7AnswerKey) ?? {
    answers: [],
  };
  const questions = c.questions ?? [];
  const answers = k.answers ?? [];

  const set = (nc: Partial<typeof c>, na?: number[]) =>
    onChange({ ...c, ...nc } as BlockContent, {
      answers: na ?? answers,
    } as BlockAnswerKey);

  function newQuestion(): ChoiceQuestion {
    return {
      text: "",
      options: Array.from({ length: optionCount }, () => ""),
    };
  }

  return (
    <>
      <Prompt value={c.prompt ?? ""} onChange={(prompt) => set({ prompt })} />

      {withAudio && (
        <div className="mb-4">
          <SectionTitle>File âm thanh</SectionTitle>
          <AssetPicker
            bookId={bookId}
            kind="audio"
            assetId={(c as Type4Content).audioAssetId}
            onChange={(audioAssetId) =>
              set({ audioAssetId } as Partial<typeof c>)
            }
          />
        </div>
      )}

      <SectionTitle>Câu hỏi</SectionTitle>

      <div className="mb-3 flex flex-col gap-2.5">
        {questions.map((q, i) => (
          <div key={i} className="cp-card p-3">
            <div className="mb-2 flex items-center gap-2">
              <Num>{i + 1}</Num>
              {showQuestionText && (
                <input
                  className="cp-input cn min-w-0 flex-1 !py-1 text-sm"
                  value={q.text ?? ""}
                  placeholder="Nhập nội dung câu hỏi…"
                  onChange={(e) =>
                    set({
                      questions: questions.map((x, j) =>
                        j === i ? { ...x, text: e.target.value } : x,
                      ),
                    } as Partial<typeof c>)
                  }
                />
              )}
              {!showQuestionText && <span className="flex-1" />}
              <RemoveButton
                onClick={() =>
                  set(
                    {
                      questions: questions.filter((_, j) => j !== i),
                    } as Partial<typeof c>,
                    answers.filter((_, j) => j !== i),
                  )
                }
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {Array.from({ length: optionCount }, (_, o) => {
                const isAnswer = answers[i] === o;
                return (
                  <label
                    key={o}
                    className={[
                      "flex flex-1 min-w-[150px] cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 transition",
                      isAnswer
                        ? "border-[var(--cp-success)] bg-[var(--cp-success-soft)]"
                        : "border-[var(--cp-border)] bg-white",
                    ].join(" ")}
                  >
                    <input
                      type="radio"
                      name={`ans-${i}`}
                      checked={isAnswer}
                      onChange={() =>
                        set(
                          {},
                          questions.map((_, j) =>
                            j === i ? o : (answers[j] ?? -1),
                          ),
                        )
                      }
                    />
                    <span className="shrink-0 text-xs font-semibold text-[var(--cp-text-muted)]">
                      {letterFor(o)}
                    </span>
                    <input
                      className="cn min-w-0 flex-1 bg-transparent text-sm outline-none"
                      value={q.options?.[o] ?? ""}
                      placeholder="lựa chọn…"
                      onChange={(e) =>
                        set({
                          questions: questions.map((x, j) =>
                            j === i
                              ? {
                                  ...x,
                                  options: Array.from(
                                    { length: optionCount },
                                    (_, m) =>
                                      m === o
                                        ? e.target.value
                                        : (x.options?.[m] ?? ""),
                                  ),
                                }
                              : x,
                          ),
                        } as Partial<typeof c>)
                      }
                    />
                  </label>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <AddButton
        onClick={() =>
          set({ questions: [...questions, newQuestion()] } as Partial<typeof c>, [
            ...answers,
            -1,
          ])
        }
      >
        Thêm câu hỏi
      </AddButton>

      <p className="mt-3 text-xs text-[var(--cp-text-muted)]">
        Tích vào ô tròn của lựa chọn đúng. Câu chưa tích đáp án sẽ luôn bị chấm
        là sai.
      </p>
    </>
  );
}

export function Type4Editor(props: EditorProps) {
  return (
    <ChoiceQuestionsEditor
      {...props}
      optionCount={2}
      withAudio
      showQuestionText={false}
    />
  );
}

export function Type5Editor(props: EditorProps) {
  return (
    <ChoiceQuestionsEditor
      {...props}
      optionCount={3}
      withAudio={false}
      showQuestionText
    />
  );
}

export function Type7Editor(props: EditorProps) {
  return (
    <ChoiceQuestionsEditor
      {...props}
      optionCount={3}
      withAudio
      showQuestionText
    />
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 8 — Nối câu / chọn từ điền vào chỗ trống
// ─────────────────────────────────────────────────────────────

export function Type8Editor({ content, answerKey, onChange }: EditorProps) {
  const c = content as Type8Content;
  const k = (answerKey as Type8AnswerKey) ?? { answers: [] };
  const choices = c.choices ?? [];
  const questions = c.questions ?? [];
  const answers = k.answers ?? [];

  const set = (nc: Partial<Type8Content>, na?: string[]) =>
    onChange({ ...c, ...nc }, { answers: na ?? answers });

  return (
    <>
      <Prompt value={c.prompt ?? ""} onChange={(prompt) => set({ prompt })} />

      <SectionTitle>Các lựa chọn</SectionTitle>
      <div className="mb-3 flex flex-col gap-2">
        {choices.map((ch, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="mt-1.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--cp-primary-soft)] text-[11px] font-semibold text-[var(--cp-primary)]">
              {letterFor(i)}
            </span>
            <input
              className="cp-input cn min-w-0 flex-1 !py-1 text-sm"
              value={ch.text ?? ""}
              placeholder="Nội dung lựa chọn…"
              onChange={(e) =>
                set({
                  choices: choices.map((x, j) =>
                    j === i ? { ...x, text: e.target.value } : x,
                  ),
                })
              }
            />
            <RemoveButton
              onClick={() => set({ choices: choices.filter((_, j) => j !== i) })}
            />
          </div>
        ))}
      </div>
      <div className="mb-5">
        <AddButton
          onClick={() =>
            set({
              choices: [
                ...choices,
                { label: letterFor(choices.length), text: "" },
              ],
            })
          }
        >
          Thêm lựa chọn
        </AddButton>
      </div>

      <SectionTitle>Câu hỏi và đáp án</SectionTitle>
      <div className="mb-3 flex flex-col gap-2">
        {questions.map((q, i) => (
          <div key={i} className="flex items-center gap-2">
            <Num>{i + 1}</Num>
            <input
              className="cp-input cn min-w-0 flex-1 !py-1 text-sm"
              value={q.text ?? ""}
              placeholder="Nhập nội dung câu hỏi…"
              onChange={(e) =>
                set({
                  questions: questions.map((x, j) =>
                    j === i ? { ...x, text: e.target.value } : x,
                  ),
                })
              }
            />
            <LabelSelect
              value={answers[i] ?? ""}
              options={choices.map((ch, j) => ({
                label: letterFor(j),
                text: ch.text ?? "",
              }))}
              onChange={(v) =>
                set(
                  {},
                  questions.map((_, j) => (j === i ? v : (answers[j] ?? ""))),
                )
              }
            />
            <RemoveButton
              onClick={() =>
                set(
                  { questions: questions.filter((_, j) => j !== i) },
                  answers.filter((_, j) => j !== i),
                )
              }
            />
          </div>
        ))}
      </div>

      <AddButton
        onClick={() =>
          set({ questions: [...questions, { text: "" }] }, [...answers, ""])
        }
      >
        Thêm câu hỏi
      </AddButton>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 9 — Đoạn âm thanh (không phải bài tập)
// ─────────────────────────────────────────────────────────────

export function Type9Editor({ bookId, content, onChange }: EditorProps) {
  const c = content as Type9Content;
  const set = (next: Partial<Type9Content>) => onChange({ ...c, ...next }, null);

  return (
    <>
      <input
        className="cp-input mb-3 font-medium"
        value={c.caption ?? ""}
        placeholder="Nhãn hiển thị, ví dụ: Hội thoại bài 3 (để trống cũng được)"
        onChange={(e) => set({ caption: e.target.value })}
      />

      <AssetPicker
        bookId={bookId}
        kind="audio"
        assetId={c.audioAssetId}
        placeholder="Kéo thả file âm thanh vào đây"
        onChange={(audioAssetId) => set({ audioAssetId })}
      />

      <p className="mt-2 text-xs leading-relaxed text-[var(--cp-text-muted)]">
        Học viên sẽ thấy một trình phát có nút chạy, thanh tua, chỉnh tốc độ và
        âm lượng. Không có câu hỏi, không chấm điểm.
      </p>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Loại 10 — Ảnh (không phải bài tập)
// ─────────────────────────────────────────────────────────────

export function Type10Editor({ bookId, content, onChange }: EditorProps) {
  const c = content as Type10Content;
  const set = (next: Partial<Type10Content>) =>
    onChange({ ...c, ...next }, null);

  return (
    <>
      <input
        className="cp-input mb-3 font-medium"
        value={c.caption ?? ""}
        placeholder="Chú thích dưới ảnh (để trống cũng được)"
        onChange={(e) => set({ caption: e.target.value })}
      />

      <AssetPicker
        bookId={bookId}
        kind="image"
        assetId={c.imageAssetId}
        placeholder="Kéo thả ảnh vào đây"
        onChange={(imageAssetId) => set({ imageAssetId })}
      />

      <p className="mt-2 text-xs leading-relaxed text-[var(--cp-text-muted)]">
        Học viên bấm vào ảnh sẽ mở toàn màn hình, phóng to thu nhỏ được.
      </p>
    </>
  );
}

// ─────────────────────────────────────────────────────────────
// Bộ chọn trình soạn theo loại
// ─────────────────────────────────────────────────────────────

export function BlockEditorBody({
  blockType,
  ...props
}: EditorProps & { blockType: BlockType }) {
  switch (blockType) {
    case 1:
      return <Type1Editor {...props} />;
    case 2:
      return <Type2Editor {...props} />;
    case 3:
      return <Type3Editor {...props} />;
    case 4:
      return <Type4Editor {...props} />;
    case 5:
      return <Type5Editor {...props} />;
    case 6:
      return <Type6Editor {...props} />;
    case 7:
      return <Type7Editor {...props} />;
    case 8:
      return <Type8Editor {...props} />;
    case 9:
      return <Type9Editor {...props} />;
    case 10:
      return <Type10Editor {...props} />;
    default:
      return null;
  }
}

// Dùng lại ở nơi khác nếu cần
export type { LabeledImage, LabeledText };
