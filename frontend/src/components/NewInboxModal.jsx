import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  RefreshCw,
  X,
} from "lucide-react";

const RELAY_OPTIONS = [
  { key: "mailtm", label: "Mail.tm Live", hint: "@euploading.com" },
  { key: "sharklasers", label: "SharkLasers", hint: "@sharklasers.com" },
  { key: "guerrilla", label: "GuerrillaMail", hint: "@guerrillamailblock.com" },
  { key: "grr_la", label: "Grr.la / Pokemail", hint: "@grr.la" },
];

export default function NewInboxModal({
  open,
  onClose,
  customDomains,
  selectedDomain,
  onSelectDomain,
  onOpenCustom,
  onGenerateRandom,
  history,
  onSelectHistory,
  busyCustom,
  busyRandom,
  errorText,
  onClearError,
}) {
  const [handle, setHandle] = useState("");
  const [relaysOpen, setRelaysOpen] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setHandle("");
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const submitCustom = (e) => {
    e.preventDefault();
    onOpenCustom(handle, selectedDomain);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-inbox-modal-title"
      onClick={onClose}
    >
      <div
        className="arc-card animate-arc-in relative w-full max-w-md rounded-3xl p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute right-5 top-5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-zinc-400 transition hover:border-white/25 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-widest text-[#2EE59D]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#2EE59D] shadow-[0_0_8px_#2EE59D]" />
          New Inbox
        </div>

        <h2 id="new-inbox-modal-title" className="text-2xl font-bold tracking-tight text-white">
          Get a disposable address.
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
          Type any name, or generate a random one. Everything in the inbox is deleted after 24 hours.
        </p>

        <form onSubmit={submitCustom} className="mt-5 space-y-3">
          <div>
            <label
              htmlFor="modal-custom-handle"
              className="mb-1.5 block font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-400"
            >
              Pick your address
            </label>
            <div className="arc-input-box flex items-center rounded-2xl px-3.5 py-3 focus-within:border-[#2EE59D]/50">
              <input
                ref={inputRef}
                id="modal-custom-handle"
                type="text"
                value={handle}
                onChange={(e) => {
                  setHandle(e.target.value);
                  if (errorText) onClearError();
                }}
                placeholder="anything"
                maxLength={48}
                className="min-w-0 flex-1 bg-transparent font-mono text-sm text-white placeholder-zinc-500 outline-none"
              />
              {customDomains.length > 1 ? (
                <select
                  value={selectedDomain}
                  onChange={(e) => onSelectDomain(e.target.value)}
                  aria-label="Select domain"
                  className="ml-2 rounded-lg border border-white/[0.1] bg-[#0e131d] px-2 py-1 font-mono text-xs text-[#6EE7B7] outline-none"
                >
                  {customDomains.map((dom) => (
                    <option key={dom} value={dom}>
                      @{dom}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="ml-2 shrink-0 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 font-mono text-xs text-[#6EE7B7]">
                  @{selectedDomain}
                </span>
              )}
            </div>
          </div>

          {errorText && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{errorText}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busyCustom || busyRandom}
            className="arc-btn-white-glow w-full py-3"
          >
            <span>{busyCustom ? "Opening inbox..." : "Open inbox"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-white/[0.08]" />
          <span className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">or</span>
          <div className="h-px flex-1 bg-white/[0.08]" />
        </div>

        <button
          type="button"
          onClick={() => onGenerateRandom("custom_24h")}
          disabled={busyCustom || busyRandom}
          className="arc-btn-dark w-full py-3"
        >
          <RefreshCw className={`h-4 w-4 text-[#2EE59D] ${busyRandom ? "animate-spin" : ""}`} />
          <span>{busyRandom ? "Generating a random address..." : "Generate a random address"}</span>
        </button>

        {history.length > 0 && (
          <div className="mt-5 border-t border-white/[0.08] pt-4">
            <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-zinc-400">
              <Clock className="h-3 w-3 text-[#2EE59D]" />
              <span>Recent active inboxes</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {history.slice(0, 4).map((item) => (
                <button
                  key={item.email}
                  type="button"
                  onClick={() => onSelectHistory(item)}
                  className="max-w-full truncate rounded-full border border-white/[0.09] bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-[#2EE59D]/45 hover:text-white"
                >
                  {item.email}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 border-t border-white/[0.08] pt-3">
          <button
            type="button"
            onClick={() => setRelaysOpen((v) => !v)}
            className="flex w-full items-center justify-between text-xs text-zinc-400 transition hover:text-zinc-200"
          >
            <span>Need Mail.tm or GuerrillaMail fallback domains?</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${relaysOpen ? "rotate-180" : ""}`} />
          </button>

          {relaysOpen && (
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {RELAY_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  disabled={busyCustom || busyRandom}
                  onClick={() => onGenerateRandom(opt.key)}
                  className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-left transition hover:border-sky-400/35 hover:bg-sky-400/10"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium text-white">{opt.label}</div>
                    <div className="truncate font-mono text-[10px] text-zinc-400">{opt.hint}</div>
                  </div>
                  <Check className="h-3 w-3 shrink-0 text-sky-400 opacity-70" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
