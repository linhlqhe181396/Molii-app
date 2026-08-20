"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  UNGRADED_BLOCK_TYPES,
  type BlockAnswers,
  type BlockDto,
  emptyAnswers,
} from "@/lib/types";
import { BlockViewBody } from "./views";

/** Tự động lưu mỗi phút (quy tắc số 20). */
const AUTOSAVE_MS = 60_000;

interface GradeResponse {
  correct: number;
  total: number;
  perQuestion: boolean[];
  best: { correct: number; total: number };
  attemptCount: number;
}

/**
 * Một ô bài tập ở màn hình học của học viên.
 *
 * Chế độ TỰ DO (quy tắc use case B): không đếm giờ, không giới hạn số lần,
 * kết quả không vào thống kê của giáo viên. Chế độ làm bài được giao — có
 * đồng hồ đếm ngược và giới hạn số lần — thuộc giai đoạn 5.
 */
export default function ExerciseCard({ block }: { block: BlockDto }) {
  const ungraded = UNGRADED_BLOCK_TYPES.includes(block.blockType);

  const [answers, setAnswers] = useState<BlockAnswers>(() =>
    emptyAnswers(block.blockType, block.content),
  );
  const [result, setResult] = useState<GradeResponse | null>(null);
  const [best, setBest] = useState<{ correct: number; total: number } | null>(
    null,
  );
  const [attemptCount, setAttemptCount] = useState(0);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const dirtyRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;

  // ───────── Khôi phục bài làm dở khi mở trang ─────────
  useEffect(() => {
    if (ungraded) return;
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch(`/api/blocks/${block.id}/state`);
        if (!res.ok || cancelled) return;
        const data = await res.json();

        if (Array.isArray(data.draft) && data.draft.length > 0) {
          setAnswers(data.draft);
        }
        setBest(data.best ?? null);
        setAttemptCount(data.attemptCount ?? 0);
      } catch {
        // Không đọc được thì cứ làm từ đầu, không cần báo lỗi
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [block.id, ungraded]);

  // ───────── Tự động lưu ─────────
  const saveDraft = useCallback(async () => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    try {
      await fetch(`/api/blocks/${block.id}/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answersRef.current }),
      });
      setSavedAt(new Date());
    } catch {
      // Mất mạng thì để lần sau lưu tiếp
      dirtyRef.current = true;
    }
  }, [block.id]);

  useEffect(() => {
    if (ungraded) return;
    const timer = setInterval(saveDraft, AUTOSAVE_MS);

    // Rời trang thì lưu ngay, đừng chờ hết một phút
    const onLeave = () => {
      if (dirtyRef.current) {
        navigator.sendBeacon?.(
          `/api/blocks/${block.id}/draft`,
          new Blob([JSON.stringify({ answers: answersRef.current })], {
            type: "application/json",
          }),
        );
      }
    };
    window.addEventListener("pagehide", onLeave);

    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", onLeave);
      saveDraft();
    };
  }, [block.id, ungraded, saveDraft]);

  function handleChange(next: BlockAnswers) {
    setAnswers(next);
    dirtyRef.current = true;
  }

  // ───────── Chấm điểm ─────────
  async function grade() {
    setGrading(true);
    setError(null);
    try {
      const res = await fetch(`/api/blocks/${block.id}/grade`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });

      // Đọc dạng chữ trước rồi mới thử hiểu thành JSON. Máy chủ hỏng thì nó
      // trả về một trang HTML, và JSON.parse sẽ văng ra ngoại lệ — rơi thẳng
      // vào nhánh "mất kết nối" dù mạng vẫn tốt.
      const raw = await res.text();
      let data: GradeResponse & { error?: string };
      try {
        data = JSON.parse(raw);
      } catch {
        setError(
          `Máy chủ trả về lỗi (mã ${res.status}). Xem cửa sổ Terminal đang chạy npm run dev để biết chi tiết.`,
        );
        return;
      }

      if (!res.ok) {
        setError(data.error ?? "Không chấm được bài");
        return;
      }

      setResult(data);
      setBest(data.best);
      setAttemptCount(data.attemptCount);
      dirtyRef.current = false;
    } catch {
      setError("Mất kết nối. Kiểm tra đường truyền rồi bấm lại.");
    } finally {
      setGrading(false);
    }
  }

  /** Làm lại từ đầu. Điểm cao nhất vẫn giữ nguyên. */
  async function reset() {
    setResult(null);
    setError(null);
    setAnswers(emptyAnswers(block.blockType, block.content));
    dirtyRef.current = false;
    await fetch(`/api/blocks/${block.id}/draft`, { method: "DELETE" });
  }

  const scoreText = result ? `${result.correct}/${result.total}` : null;
  const bestText = best && best.total > 0 ? `${best.correct}/${best.total}` : null;

  return (
    <div className="cp-card my-4 p-4">
      {/* Đầu ô */}
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[var(--cp-border)] pb-2.5">
        {/* Bỏ nhãn tên loại ở đây. Đề bài ngay bên dưới đã nói rõ phải làm
            gì, còn tên loại chỉ có ý nghĩa với admin lúc dựng bài — với học
            viên nó chỉ chiếm chỗ. */}
        <span className="flex-1" />

        {!ungraded && (
          <>
            <Stat label="Số lần đã làm" value={String(attemptCount)} />
            {scoreText && (
              <Stat label="Điểm số" value={scoreText} tone="primary" />
            )}
            {bestText && <Stat label="Cao nhất" value={bestText} />}
          </>
        )}
      </div>

      <BlockViewBody
        blockType={block.blockType}
        content={block.content}
        answers={answers}
        onChange={handleChange}
        perQuestion={result?.perQuestion ?? null}
        locked={result !== null}
      />

      {error && (
        <div className="mt-3 rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
          {error}
        </div>
      )}

      {/* Chân ô */}
      {!ungraded && (
        <div className="mt-4 flex items-center gap-2 border-t border-[var(--cp-border)] pt-3">
          <span className="flex-1 text-xs text-[var(--cp-text-muted)]">
            {result
              ? result.correct === result.total
                ? "Đúng hết. Bấm Làm lại nếu muốn luyện thêm."
                : "Bấm Làm lại để thử lại từ đầu."
              : savedAt
                ? `Đã tự động lưu lúc ${savedAt.toLocaleTimeString("vi-VN")}`
                : "Bài làm được tự động lưu mỗi phút."}
          </span>

          <button
            type="button"
            className="cp-btn cp-btn-ghost text-sm"
            onClick={reset}
            disabled={grading}
          >
            Làm lại
          </button>

          {!result && (
            <button
              type="button"
              className="cp-btn cp-btn-primary text-sm"
              onClick={grade}
              disabled={grading}
            >
              {grading ? "Đang chấm…" : "Chấm điểm"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: "primary";
}) {
  return (
    <span className="flex items-baseline gap-1.5 rounded-md border border-[var(--cp-border)] px-2 py-0.5">
      <span className="text-[11px] text-[var(--cp-text-muted)]">{label}</span>
      <span
        className={[
          "text-sm font-semibold tabular-nums",
          tone === "primary" ? "text-[var(--cp-primary)]" : "",
        ].join(" ")}
      >
        {value}
      </span>
    </span>
  );
}
