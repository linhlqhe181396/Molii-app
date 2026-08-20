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

/** Thỉnh thoảng hỏi lại máy chủ xem còn bao nhiêu giây. */
const RESYNC_MS = 30_000;

interface AssignedState {
  itemId: number;
  attemptsUsed: number;
  maxAttempts: number | null;
  timeLimitSeconds: number | null;
  attemptId: number | null;
  remainingSeconds: number | null;
  draft: BlockAnswers | null;
  outOfAttempts: boolean;
  pastDeadline: boolean;
  lastResult: { correct: number; total: number } | null;
}

interface GradeResult {
  correct: number;
  total: number;
  perQuestion: boolean[];
}

function fmt(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/**
 * Ô bài tập ở CHẾ ĐỘ ĐƯỢC GIAO.
 *
 * Tách hẳn khỏi ô bài tập tự do, không gộp làm một, vì hai chế độ khác nhau ở
 * gần như mọi hành vi: đồng hồ, số lần, nơi lưu bài, nơi gửi kết quả. Gộp lại
 * thì mỗi nhánh đều phải hỏi "đang ở chế độ nào", và chỉ cần quên một chỗ là
 * bài được giao lặng lẽ chấm như bài tự do — sai mà không ai thấy.
 *
 * ĐỒNG HỒ CHẠY Ở MÁY CHỦ. Con số đếm ngược ở đây chỉ để nhìn: nó tự trừ mỗi
 * giây cho mượt, nhưng cứ nửa phút lại hỏi lại máy chủ một lần, và lúc chấm
 * thì máy chủ mới là bên quyết định còn giờ hay hết giờ.
 */
export default function AssignedExerciseCard({
  block,
  itemId,
}: {
  block: BlockDto;
  itemId: number;
}) {
  const ungraded = UNGRADED_BLOCK_TYPES.includes(block.blockType);

  const [state, setState] = useState<AssignedState | null>(null);
  const [answers, setAnswers] = useState<BlockAnswers>(() =>
    emptyAnswers(block.blockType, block.content),
  );
  const [result, setResult] = useState<GradeResult | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const dirtyRef = useRef(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const submittingRef = useRef(false);

  /** Gọi API, đọc chữ trước rồi mới bóc JSON — máy chủ lỗi nặng trả về HTML. */
  const call = useCallback(
    async (
      url: string,
      init: RequestInit,
    ): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> => {
      const res = await fetch(url, init);
      const text = await res.text();
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(text);
      } catch {
        data = { error: `Máy chủ trả về lỗi (mã ${res.status})` };
      }
      return { ok: res.ok, status: res.status, data };
    },
    [],
  );

  const applyState = useCallback((s: AssignedState) => {
    setState(s);
    setRemaining(s.remainingSeconds);
    if (s.draft && s.draft.length > 0) setAnswers(s.draft);
  }, []);

  // ───────── Mở lượt khi vào ô ─────────
  useEffect(() => {
    if (ungraded) return;
    let cancelled = false;

    (async () => {
      const { ok, data } = await call(`/api/assigned/${itemId}`, {
        method: "POST",
      });
      if (cancelled) return;

      if (!ok) {
        setError((data.error as string) ?? "Không mở được bài");
        if (data.state) applyState(data.state as AssignedState);
        return;
      }
      applyState(data as unknown as AssignedState);
    })();

    return () => {
      cancelled = true;
    };
  }, [itemId, ungraded, call, applyState]);

  // ───────── Đồng hồ đếm ngược ─────────
  const submit = useCallback(
    async (auto: boolean) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setBusy(true);
      setError(null);

      const { ok, data } = await call(`/api/assigned/${itemId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answersRef.current }),
      });

      setBusy(false);
      submittingRef.current = false;

      if (!ok) {
        setError((data.error as string) ?? "Không chấm được bài");
        return;
      }

      setResult(data.result as GradeResult);
      applyState(data.state as AssignedState);
      setRemaining(null);
      dirtyRef.current = false;
      setNotice(
        auto
          ? "Hết giờ. Bài đã được chấm bằng phần bạn làm được tới lúc đó."
          : null,
      );
    },
    [itemId, call, applyState],
  );

  useEffect(() => {
    if (remaining == null || result) return;

    if (remaining <= 0) {
      // Hết giờ thì tự nộp. Máy chủ cũng tự chốt lượt này dù trình duyệt có
      // đóng — chỗ này chỉ để học viên thấy kết quả ngay mà không phải tải lại.
      submit(true);
      return;
    }

    const t = setTimeout(() => setRemaining((r) => (r == null ? null : r - 1)), 1000);
    return () => clearTimeout(t);
  }, [remaining, result, submit]);

  // Hỏi lại máy chủ cho khỏi lệch giờ.
  //
  // CỐ Ý KHÔNG để `remaining` trong danh sách phụ thuộc: con số đó đổi mỗi
  // giây, mà mỗi lần đổi là hiệu ứng chạy lại và bộ hẹn giờ bị hủy trước khi
  // kịp nổ — nửa phút một lần sẽ thành không bao giờ.
  const hasTimer = state?.timeLimitSeconds != null && state?.attemptId != null;

  useEffect(() => {
    if (ungraded || result || !hasTimer) return;

    const t = setInterval(async () => {
      const { ok, data } = await call(`/api/assigned/${itemId}`, {
        method: "GET",
      });
      if (!ok) return;
      const s = data as unknown as AssignedState;
      setState(s);
      if (s.remainingSeconds != null) setRemaining(s.remainingSeconds);
    }, RESYNC_MS);

    return () => clearInterval(t);
  }, [itemId, ungraded, result, hasTimer, call]);

  // ───────── Tự động lưu ─────────
  const saveDraft = useCallback(async () => {
    if (!dirtyRef.current || result) return;
    dirtyRef.current = false;
    try {
      await fetch(`/api/assigned/${itemId}/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answersRef.current }),
      });
      setSavedAt(new Date());
    } catch {
      dirtyRef.current = true;
    }
  }, [itemId, result]);

  useEffect(() => {
    if (ungraded) return;
    const timer = setInterval(saveDraft, AUTOSAVE_MS);

    // Rời trang thì lưu ngay. KHÔNG chốt lượt ở đây: chuyển sang ô khác vẫn
    // là đang làm bài, đồng hồ ô này phải chạy tiếp. Việc chốt những lượt bị
    // bỏ hẳn do máy chủ tự làm.
    const onLeave = () => {
      if (dirtyRef.current) {
        navigator.sendBeacon?.(
          `/api/assigned/${itemId}/draft`,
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
  }, [itemId, ungraded, saveDraft]);

  function handleChange(next: BlockAnswers) {
    setAnswers(next);
    dirtyRef.current = true;
  }

  /** Mở một lượt mới sau khi đã chấm xong lượt trước. */
  async function again() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const { ok, data } = await call(`/api/assigned/${itemId}`, {
      method: "POST",
    });
    setBusy(false);

    if (!ok) {
      setError((data.error as string) ?? "Không mở được lượt mới");
      if (data.state) applyState(data.state as AssignedState);
      return;
    }

    setResult(null);
    setAnswers(emptyAnswers(block.blockType, block.content));
    dirtyRef.current = false;
    applyState(data as unknown as AssignedState);
  }

  if (ungraded) {
    // Dạng 1 không chấm điểm, nên không có lượt nào để tính
    return (
      <div className="cp-card my-4 p-4">
        <BlockViewBody
          blockType={block.blockType}
          content={block.content}
          answers={answers}
          onChange={handleChange}
          perQuestion={null}
          locked={false}
        />
      </div>
    );
  }

  const attemptsText =
    state?.maxAttempts != null
      ? `${state.attemptsUsed}/${state.maxAttempts}`
      : state
        ? String(state.attemptsUsed)
        : "…";

  const canTryAgain =
    result != null &&
    state != null &&
    !state.pastDeadline &&
    (state.maxAttempts == null || state.attemptsUsed < state.maxAttempts);

  const lowTime = remaining != null && remaining <= 30;

  return (
    <div
      id={`block-${block.id}`}
      className="cp-card my-4 border-[var(--cp-primary)] p-4 shadow-sm"
    >
      {/* Đầu ô */}
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[var(--cp-border)] pb-2.5">
        <span className="rounded-full bg-[var(--cp-primary)] px-2.5 py-0.5 text-[11px] font-medium text-white">
          Bài được giao
        </span>

        <span className="flex-1" />

        {remaining != null && !result && (
          <span
            className={[
              "flex items-baseline gap-1.5 rounded-md border px-2 py-0.5 tabular-nums",
              lowTime
                ? "border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] text-[var(--cp-danger)]"
                : "border-[var(--cp-border)]",
            ].join(" ")}
          >
            <span className="text-[11px]">Còn lại</span>
            <span className="text-sm font-semibold">{fmt(remaining)}</span>
          </span>
        )}

        <Stat label="Lượt" value={attemptsText} />
        {result && (
          <Stat
            label="Điểm số"
            value={`${result.correct}/${result.total}`}
            tone="primary"
          />
        )}
        {!result && state?.lastResult && (
          <Stat
            label="Lần trước"
            value={`${state.lastResult.correct}/${state.lastResult.total}`}
          />
        )}
      </div>

      <BlockViewBody
        blockType={block.blockType}
        content={block.content}
        answers={answers}
        onChange={handleChange}
        perQuestion={result?.perQuestion ?? null}
        locked={result !== null || state?.attemptId == null}
      />

      {notice && (
        <div className="mt-3 rounded-lg border border-[var(--cp-border-strong)] bg-[#faf3e3] px-3 py-2 text-sm">
          {notice}
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-lg border border-[var(--cp-danger)] bg-[var(--cp-danger-soft)] px-3 py-2 text-sm text-[var(--cp-danger)]">
          {error}
        </div>
      )}

      {/* Chân ô */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--cp-border)] pt-3">
        <span className="flex-1 text-xs leading-relaxed text-[var(--cp-text-muted)]">
          {result
            ? canTryAgain
              ? "Đã tính một lượt. Bấm Làm lượt mới nếu muốn thử lại."
              : "Đã tính một lượt. Bạn đã dùng hết số lần cho phép."
            : state?.attemptId == null
              ? "Chưa mở được lượt làm."
              : savedAt
                ? `Đã tự động lưu lúc ${savedAt.toLocaleTimeString("vi-VN")}`
                : "Thoát ra giữa chừng cũng tính là một lượt — bài sẽ được chấm bằng phần bạn đã làm."}
        </span>

        {canTryAgain && (
          <button
            type="button"
            className="cp-btn cp-btn-ghost text-sm"
            onClick={again}
            disabled={busy}
          >
            Làm lượt mới
          </button>
        )}

        {!result && state?.attemptId != null && (
          <button
            type="button"
            className="cp-btn cp-btn-primary text-sm"
            onClick={() => submit(false)}
            disabled={busy}
          >
            {busy ? "Đang chấm…" : "Chấm điểm"}
          </button>
        )}
      </div>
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
