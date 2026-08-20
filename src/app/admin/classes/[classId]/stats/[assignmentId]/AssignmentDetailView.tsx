"use client";

import { useState } from "react";
import { BlockViewBody } from "@/components/blocks/views";
import type {
  AssignmentDetail,
  AttemptDetail,
  StudentDetail,
} from "@/lib/assignmentDetail";
import { BLOCK_TYPE_NAMES } from "@/lib/types";

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtDuration(seconds: number | null): string {
  if (seconds == null) return "—";
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}′${String(s).padStart(2, "0")}″` : `${s}″`;
}

const END_REASON_LABEL: Record<string, string> = {
  submit: "bấm chấm điểm",
  timeout: "hết giờ",
  abandoned: "thoát giữa chừng",
  reset: "làm lại",
};

/**
 * Chi tiết một đợt giao bài.
 *
 * Bài làm của học viên MẶC ĐỊNH THU GỌN, bấm mới mở ra. Một đợt giao mười ô
 * cho hai mươi học viên là hai trăm bài làm — bày hết ra thì cuộn mỏi tay mà
 * vẫn không thấy cái mình cần.
 */
export default function AssignmentDetailView({
  detail,
}: {
  detail: AssignmentDetail;
}) {
  return (
    <div className="space-y-5">
      {/* ───────── Đầu trang ───────── */}
      <div>
        <h1 className="text-xl font-semibold">{detail.title}</h1>
        <p className="mt-0.5 text-sm text-[var(--cp-text-muted)]">
          {detail.bookTitle} · {detail.blockCount} ô bài tập · giao{" "}
          {fmtDate(detail.assignedAt)}
          {detail.deadline && <> · hạn {fmtDate(detail.deadline)}</>}
        </p>
      </div>

      {detail.statsLocked ? (
        <div className="rounded-lg border border-[var(--cp-border-strong)] bg-[#faf3e3] px-4 py-3 text-sm leading-relaxed">
          Thống kê của đợt giao này <b>đã bị khóa</b>, vì người giao nó (
          {detail.createdByName}) đã bị xóa khỏi hệ thống. Học viên vẫn làm
          được những bài này, nhưng kết quả không mở xem lại được — kể cả tài
          khoản quản lý.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Đã làm"
              value={`${detail.doneStudents}/${detail.totalStudents}`}
            />
            <Stat label="Số ô bài tập" value={String(detail.blockCount)} />
            <Stat
              label="Thời gian"
              value={
                detail.mixedLimits
                  ? "mỗi nhóm khác nhau"
                  : detail.timeLimitSeconds == null
                    ? "không giới hạn"
                    : fmtDuration(detail.timeLimitSeconds)
              }
            />
            <Stat
              label="Số lần làm"
              value={
                detail.mixedLimits
                  ? "mỗi nhóm khác nhau"
                  : detail.maxAttempts == null
                    ? "không giới hạn"
                    : String(detail.maxAttempts)
              }
            />
          </section>

          {/* ───────── Từng học viên ───────── */}
          <section className="space-y-3">
            {detail.students.length === 0 ? (
              <div className="cp-card px-5 py-10 text-center text-sm text-[var(--cp-text-muted)]">
                Đợt này chưa giao cho học viên nào.
              </div>
            ) : (
              detail.students.map((s) => <StudentCard key={s.studentId} s={s} />)
            )}
          </section>
        </>
      )}
    </div>
  );
}

function StudentCard({ s }: { s: StudentDetail }) {
  const [open, setOpen] = useState(false);
  const nothing = s.attempts.length === 0;

  return (
    <div className="cp-card overflow-hidden">
      <button
        type="button"
        onClick={() => !nothing && setOpen((v) => !v)}
        className={[
          "flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-left text-sm",
          nothing ? "cursor-default" : "transition hover:bg-[#faf3e3]",
        ].join(" ")}
      >
        <span className="min-w-[120px] font-medium">{s.username}</span>

        {nothing ? (
          <span className="text-[var(--cp-text-muted)]">Chưa làm bài nào</span>
        ) : (
          <>
            <span className="text-[var(--cp-text-muted)]">
              Đã làm {s.doneBlocks}/{s.totalBlocks} ô · {s.attempts.length} lượt
            </span>

            <span className="ml-auto font-semibold tabular-nums">
              {s.totalSum > 0 ? `${s.correctSum}/${s.totalSum}` : "—"}
            </span>

            <span className="text-xs text-[var(--cp-text-muted)]">
              {open ? "▲ thu gọn" : "▼ xem bài làm"}
            </span>
          </>
        )}
      </button>

      {open && (
        <div className="space-y-3 border-t border-[var(--cp-border)] bg-[#fdfaf3] px-5 py-4">
          {s.attempts.map((a, i) => (
            <AttemptCard key={`${a.attemptId}-${i}`} a={a} />
          ))}
        </div>
      )}
    </div>
  );
}

function AttemptCard({ a }: { a: AttemptDetail }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-lg border border-[var(--cp-border)] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-left text-sm transition hover:bg-[#faf3e3]"
      >
        <span className="font-medium">
          {BLOCK_TYPE_NAMES[a.blockType]}
        </span>

        <span className="text-xs text-[var(--cp-text-muted)]">
          {fmtDate(a.submittedAt)} · {fmtDuration(a.durationSeconds)}
          {a.endReason && <> · {END_REASON_LABEL[a.endReason] ?? a.endReason}</>}
        </span>

        <span className="ml-auto font-semibold tabular-nums">
          {a.correct}/{a.total}
        </span>

        <span className="text-xs text-[var(--cp-text-muted)]">
          {open ? "▲" : "▼"}
        </span>
      </button>

      {open && (
        <div className="border-t border-[var(--cp-border)] px-4 py-3">
          {/* Đề bài lấy từ bản ĐÃ ĐÓNG BĂNG lúc giao, kèm đúng bài học viên đã
              nộp. Khóa lại để không ai sửa nhầm thành bài của học viên. */}
          <BlockViewBody
            blockType={a.blockType}
            content={a.content}
            answers={a.answers}
            onChange={() => {}}
            perQuestion={a.perQuestion}
            locked
          />
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="cp-card px-4 py-3">
      <div className="text-[0.95rem] font-semibold">{value}</div>
      <div className="text-xs text-[var(--cp-text-muted)]">{label}</div>
    </div>
  );
}
