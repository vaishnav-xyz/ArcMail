import React, { useEffect } from "react";
import { Flame, Trash2, X } from "lucide-react";

export default function BurnInboxModal({
  open,
  email,
  busy,
  onClose,
  onBurnMessages,
  onDestroyMailbox,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="burn-modal-title"
      onClick={onClose}
    >
      <div
        className="arc-card animate-arc-in relative w-full max-w-md rounded-3xl p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="absolute right-5 top-5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-zinc-400 transition hover:border-white/25 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-rose-400/30 bg-rose-500/15 text-rose-300">
          <Flame className="h-5 w-5" />
        </div>

        <h2 id="burn-modal-title" className="text-xl font-bold tracking-tight text-white">
          Burn this inbox?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          Every message in <span className="font-mono text-zinc-200">{email}</span> will be deleted for good. The inbox stays open for the rest of its 24 hours.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="arc-btn-dark flex-1"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onBurnMessages}
            disabled={busy}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_-4px_rgba(244,63,94,0.6)] transition hover:bg-rose-400 disabled:opacity-50"
          >
            <Flame className="h-4 w-4" />
            <span>{busy ? "Burning..." : "Burn inbox"}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onDestroyMailbox}
          disabled={busy}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full py-1.5 text-xs text-zinc-400 transition hover:text-rose-300 disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Delete address completely &amp; go home</span>
        </button>
      </div>
    </div>
  );
}
