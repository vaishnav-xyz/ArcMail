import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Flame,
  FlaskConical,
  Mail,
  Plus,
  RefreshCw,
  Terminal,
} from "lucide-react";
import BurnInboxModal from "../components/BurnInboxModal";
import CopyChip from "../components/CopyChip";
import LandingSections from "../components/LandingSections";
import NewInboxModal from "../components/NewInboxModal";
import { apiRequest, formatRelativeTime } from "../lib/api";

const HISTORY_KEY = "arcmail_email_history_v1";
const POLL_SECONDS = 15;
const TTL_TOTAL_SECONDS = 86400;

function formatRemainingTtl(expiresAtIso, nowMs) {
  if (!expiresAtIso) return { label: "Active", pct: 100 };
  const target = new Date(expiresAtIso).getTime();
  if (Number.isNaN(target)) return { label: "Active", pct: 100 };
  const diffSec = Math.min(TTL_TOTAL_SECONDS, Math.max(0, Math.floor((target - nowMs) / 1000)));
  if (diffSec <= 0) return { label: "Expired", pct: 0 };
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const pct = Math.min(100, Math.max(2, Math.round((diffSec / TTL_TOTAL_SECONDS) * 100)));
  if (hrs > 0) return { label: `${hrs}h ${mins}m`, pct };
  if (mins > 0) return { label: `${mins}m`, pct };
  return { label: `${diffSec}s`, pct };
}

export default function TempMailPage({ inboxEmail, initialModalOpen, onNavigate }) {
  const [customDomains, setCustomDomains] = useState(["mail.vaishnav.fun"]);
  const [selectedDomain, setSelectedDomain] = useState("mail.vaishnav.fun");
  const [modalOpen, setModalOpen] = useState(Boolean(initialModalOpen));
  const [burnOpen, setBurnOpen] = useState(false);

  const [busyCustom, setBusyCustom] = useState(false);
  const [busyRandom, setBusyRandom] = useState(false);
  const [burning, setBurning] = useState(false);
  const [customError, setCustomError] = useState("");

  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      const now = Date.now();
      return parsed.filter(
        (item) => !item.expiresAt || new Date(item.expiresAt).getTime() > now
      );
    } catch {
      return [];
    }
  });

  const [provider, setProvider] = useState("mail.vaishnav.fun");
  const [expiresAt, setExpiresAt] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pollingLoading, setPollingLoading] = useState(false);
  const [autoPoll, setAutoPoll] = useState(true);
  const [countdown, setCountdown] = useState(POLL_SECONDS);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [viewMode, setViewMode] = useState("html");
  const [htmlTheme, setHtmlTheme] = useState("dark");
  const [simulating, setSimulating] = useState(false);
  const [copiedOtpId, setCopiedOtpId] = useState(null);
  const [copiedAddress, setCopiedAddress] = useState(false);

  useEffect(() => {
    if (initialModalOpen) {
      setModalOpen(true);
    }
  }, [initialModalOpen]);

  useEffect(() => {
    let mounted = true;
    apiRequest("/api/v1/email/options").then((res) => {
      if (!mounted) return;
      const list = res.data?.custom_domains;
      if (Array.isArray(list) && list.length > 0) {
        setCustomDomains(list);
        setSelectedDomain(list[0]);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const pushHistory = useCallback((email, prov, mode, expAt) => {
    setHistory((prev) => {
      const now = Date.now();
      const filtered = prev.filter(
        (item) =>
          item.email !== email &&
          (!item.expiresAt || new Date(item.expiresAt).getTime() > now)
      );
      const next = [
        {
          email,
          provider: prov,
          mode: mode || "custom_24h",
          expiresAt: expAt || null,
          createdAt: new Date().toISOString(),
        },
        ...filtered,
      ].slice(0, 12);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
      }
      return next;
    });
  }, []);

  const removeHistory = useCallback((emailToDrop) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.email !== emailToDrop);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
      }
      return next;
    });
  }, []);

  const fetchMessages = useCallback(async (targetEmail) => {
    if (!targetEmail) return;
    setPollingLoading(true);
    try {
      const res = await apiRequest(`/api/v1/email/${encodeURIComponent(targetEmail)}/messages`);
      if (res.ok && res.data?.success) {
        setMessages(res.data.messages || []);
        if (res.data.expires_at) {
          setExpiresAt(res.data.expires_at);
        }
      }
    } finally {
      setPollingLoading(false);
      setCountdown(POLL_SECONDS);
    }
  }, []);

  useEffect(() => {
    if (!inboxEmail) return;
    setNowMs(Date.now());
    setSelectedMessage(null);
    setMessages([]);
    const match = history.find((item) => item.email.toLowerCase() === inboxEmail.toLowerCase());
    const domainPart = inboxEmail.split("@")[1] || "mail.vaishnav.fun";
    const isCustomDom = customDomains.includes(domainPart.toLowerCase());
    setProvider(match?.provider || domainPart);
    setExpiresAt(match?.expiresAt || null);

    const loadInbox = async () => {
      if (isCustomDom) {
        const [localPart, dom] = inboxEmail.split("@");
        const ensureRes = await apiRequest("/api/v1/email/generate", {
          method: "POST",
          body: JSON.stringify({
            username: localPart,
            domain: dom,
            reuse_if_active: true,
          }),
        });
        if (ensureRes.ok && ensureRes.data?.email) {
          setExpiresAt(ensureRes.data.expires_at || null);
          setProvider(ensureRes.data.provider || dom);
          pushHistory(
            ensureRes.data.email,
            ensureRes.data.provider || dom,
            ensureRes.data.mode,
            ensureRes.data.expires_at
          );
        }
      }
      await fetchMessages(inboxEmail);
    };
    loadInbox();
  }, [inboxEmail]);

  useEffect(() => {
    if (!inboxEmail || !autoPoll) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchMessages(inboxEmail);
          return POLL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [inboxEmail, autoPoll, fetchMessages]);

  const handleOpenCustom = async (rawHandle, domain) => {
    const cleaned = (rawHandle || "").trim().toLowerCase();
    setCustomError("");
    if (!cleaned) {
      setCustomError("Enter a custom username first (e.g. alex).");
      return;
    }
    setBusyCustom(true);
    try {
      const res = await apiRequest("/api/v1/email/generate", {
        method: "POST",
        body: JSON.stringify({
          username: cleaned,
          domain: domain || selectedDomain,
          reuse_if_active: true,
        }),
      });
      if (res.ok && res.data?.email) {
        setProvider(res.data.provider || domain || selectedDomain);
        setExpiresAt(res.data.expires_at || null);
        pushHistory(
          res.data.email,
          res.data.provider || domain || selectedDomain,
          res.data.mode || "custom_24h",
          res.data.expires_at
        );
        setModalOpen(false);
        onNavigate(`/inbox/${encodeURIComponent(res.data.email)}`);
      } else {
        setCustomError(
          res.data?.error?.message || "Could not open this custom address."
        );
      }
    } catch {
      setCustomError("Could not reach the ArcMail backend. Please retry.");
    } finally {
      setBusyCustom(false);
    }
  };

  const handleGenerateRandom = async (optionKey = "custom_24h") => {
    setCustomError("");
    setBusyRandom(true);
    try {
      const res = await apiRequest("/api/v1/email/generate", {
        method: "POST",
        body: JSON.stringify({ options: [optionKey] }),
      });
      if (res.ok && res.data?.email) {
        setProvider(res.data.provider || selectedDomain);
        setExpiresAt(res.data.expires_at || null);
        pushHistory(
          res.data.email,
          res.data.provider || selectedDomain,
          res.data.mode || optionKey,
          res.data.expires_at
        );
        setModalOpen(false);
        onNavigate(`/inbox/${encodeURIComponent(res.data.email)}`);
      } else {
        setCustomError(
          res.data?.error?.message || "Failed to generate a random address. Please retry."
        );
      }
    } catch {
      setCustomError("Could not reach the ArcMail backend. Please retry.");
    } finally {
      setBusyRandom(false);
    }
  };

  const handleSelectHistory = (item) => {
    setCustomError("");
    setModalOpen(false);
    onNavigate(`/inbox/${encodeURIComponent(item.email)}`);
  };

  const handleBurnMessages = async () => {
    if (!inboxEmail || burning) return;
    setBurning(true);
    try {
      await apiRequest(`/api/v1/email/${encodeURIComponent(inboxEmail)}?messages_only=true`, {
        method: "DELETE",
      });
      setMessages([]);
      setSelectedMessage(null);
      setBurnOpen(false);
    } finally {
      setBurning(false);
    }
  };

  const handleDestroyMailbox = async () => {
    if (!inboxEmail || burning) return;
    setBurning(true);
    try {
      await apiRequest(`/api/v1/email/${encodeURIComponent(inboxEmail)}`, {
        method: "DELETE",
      });
      removeHistory(inboxEmail);
      setMessages([]);
      setSelectedMessage(null);
      setBurnOpen(false);
      onNavigate("/");
    } finally {
      setBurning(false);
    }
  };

  const openMessage = async (msg) => {
    setDetailLoading(true);
    setViewMode("html");
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, is_read: true } : m))
    );
    try {
      const res = await apiRequest(
        `/api/v1/email/${encodeURIComponent(inboxEmail)}/messages/${encodeURIComponent(msg.id)}`
      );
      if (res.ok && res.data?.message) {
        const detail = res.data.message;
        setSelectedMessage({
          ...detail,
          subject:
            detail.subject && detail.subject !== "(No Subject)"
              ? detail.subject
              : msg.subject || "(No Subject)",
        });
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSimulate = async () => {
    if (!inboxEmail || simulating) return;
    setSimulating(true);
    try {
      const res = await apiRequest(
        `/api/v1/email/${encodeURIComponent(inboxEmail)}/simulate`,
        {
          method: "POST",
          body: JSON.stringify({
            sender: "security@arc-verify.io",
            subject: "Verify your ArcMail session",
          }),
        }
      );
      if (res.ok) {
        await fetchMessages(inboxEmail);
      }
    } finally {
      setSimulating(false);
    }
  };

  const copyAddressNow = async () => {
    if (!inboxEmail) return;
    try {
      await navigator.clipboard.writeText(inboxEmail);
      setCopiedAddress(true);
      setTimeout(() => setCopiedAddress(false), 1800);
    } catch {
    }
  };

  const copyOtp = async (e, otp, id) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(otp);
      setCopiedOtpId(id);
      setTimeout(() => setCopiedOtpId(null), 1500);
    } catch {
    }
  };

  const curlCommand = useMemo(() => {
    const origin = "https://arcmail.vaishnav.fun";
    return `curl -s "${origin}/api/v1/email/${encodeURIComponent(inboxEmail || `alex@${customDomains[0]}`)}/messages"`;
  }, [inboxEmail, customDomains]);

  const wrappedHtmlBody = useMemo(() => {
    if (!selectedMessage?.html_body) return "";
    const isLight = htmlTheme === "light";
    const baseStyle = isLight
      ? `html,body{margin:0;padding:20px;background:#ffffff;color:#18181b;font-family:Inter,system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.6;word-break:break-word;} a{color:#059669;} img{max-width:100%;height:auto;border-radius:8px;}`
      : `html,body{margin:0;padding:20px;background:#07080a;color:#f4f4f5;font-family:Inter,system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.65;word-break:break-word;} [style*="color:#000"],[style*="color: #000"],[style*="color:black"],[style*="color: black"],[style*="color:rgb(0"],[style*="color: rgb(0"],[style*="color:rgb(34"],[style*="color: rgb(34"],font[color]{color:#f4f4f5 !important;} a{color:#6ee7b7 !important;} img{max-width:100%;height:auto;border-radius:8px;} pre,code{background:#14171c;color:#e4e4e7;padding:2px 6px;border-radius:4px;}`;
    return `<!doctype html><html><head><meta charset="utf-8"/><style>${baseStyle}</style></head><body>${selectedMessage.html_body}</body></html>`;
  }, [selectedMessage, htmlTheme]);

  const unreadCount = useMemo(
    () => messages.filter((m) => !m.is_read).length,
    [messages]
  );

  const ttlInfo = useMemo(
    () => formatRemainingTtl(expiresAt, nowMs),
    [expiresAt, nowMs]
  );

  const [localPart, domainPart] = useMemo(() => {
    if (!inboxEmail || !inboxEmail.includes("@")) return [inboxEmail, ""];
    const idx = inboxEmail.indexOf("@");
    return [inboxEmail.slice(0, idx), inboxEmail.slice(idx)];
  }, [inboxEmail]);

  const closeModal = () => {
    setModalOpen(false);
    setCustomError("");
    if (window.location.search.includes("open=inbox")) {
      onNavigate("/");
    }
  };

  return (
    <>
      {!inboxEmail ? (
        <LandingSections
          primaryDomain={customDomains[0] || "mail.vaishnav.fun"}
          customDomains={customDomains}
          selectedDomain={selectedDomain}
          onSelectDomain={setSelectedDomain}
          onOpenModal={() => {
            setCustomError("");
            setModalOpen(true);
          }}
          onOpenCustom={handleOpenCustom}
          onGenerateRandom={handleGenerateRandom}
          onSelectHistory={handleSelectHistory}
          history={history}
          busyCustom={busyCustom}
          busyRandom={busyRandom}
          bottomError={!modalOpen ? customError : ""}
          onClearBottomError={() => setCustomError("")}
        />
      ) : (
        <div className="animate-arc-in space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onNavigate("/")}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/25 hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Overview</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCustomError("");
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#2EE59D]/35 bg-[#2EE59D]/12 px-3.5 py-1.5 font-mono text-xs font-medium text-[#6EE7B7] transition hover:bg-[#2EE59D]/20 hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New inbox</span>
              </button>

              <button
                type="button"
                onClick={() => fetchMessages(inboxEmail)}
                disabled={pollingLoading}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3.5 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-white/25 hover:text-white disabled:opacity-45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${pollingLoading ? "animate-spin text-[#2EE59D]" : ""}`} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={handleSimulate}
                disabled={simulating}
                title="Send a local test OTP email"
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-400/10 px-3.5 py-1.5 font-mono text-xs text-sky-200 transition hover:border-sky-400/50 hover:text-white disabled:opacity-45"
              >
                <FlaskConical className="h-3.5 w-3.5 text-sky-400" />
                <span>{simulating ? "Sending..." : "Test OTP"}</span>
              </button>

              <button
                type="button"
                onClick={() => setBurnOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/25 bg-rose-400/10 px-3.5 py-1.5 font-mono text-xs text-rose-300 transition hover:border-rose-400/50 hover:text-white"
              >
                <Flame className="h-3.5 w-3.5" />
                <span>Burn</span>
              </button>
            </div>
          </div>

          <section className="arc-card rounded-3xl p-5 sm:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-400">
                  Your Inbox
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2EE59D]/30 bg-[#2EE59D]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#6EE7B7]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2EE59D]" />
                  Live
                </span>
                <span className="rounded-full border border-sky-400/25 bg-sky-400/10 px-2.5 py-0.5 font-mono text-[11px] text-sky-200">
                  relay: {provider}
                </span>
              </div>

              <CopyChip
                value={curlCommand}
                label="cURL"
                copiedLabel="Copied cURL"
                iconSize="h-3.5 w-3.5"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-sky-400/40 hover:text-white"
              />
            </div>

            <div className="arc-input-box flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
              <div className="min-w-0 select-all break-all font-mono text-base font-semibold tracking-tight sm:text-xl">
                <span className="text-white">{localPart}</span>
                <span className="text-zinc-500">{domainPart}</span>
              </div>

              <button
                type="button"
                onClick={copyAddressNow}
                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  copiedAddress
                    ? "bg-[#2EE59D] text-[#05140E]"
                    : "border border-white/[0.12] bg-white/[0.08] text-white hover:bg-white/[0.14]"
                }`}
              >
                {copiedAddress ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedAddress ? "Copied to clipboard" : "Copy"}</span>
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                  <span>Closes In</span>
                  <Clock className="h-3 w-3 text-[#2EE59D]" />
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-white">
                  {expiresAt ? ttlInfo.label : "~1h"}
                </div>
                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2EE59D] to-sky-400 transition-all duration-500"
                    style={{ width: `${expiresAt ? ttlInfo.pct : 100}%` }}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                  Messages
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-white">
                  {messages.length}
                </div>
                <div className="mt-1 font-mono text-[11px] text-zinc-500">
                  Auto-deletes after expiry
                </div>
              </div>

              <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
                  Unread
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-[#6EE7B7]">
                  {unreadCount}
                </div>
                <div className="mt-1 font-mono text-[11px] text-zinc-500">
                  Auto OTP detection on
                </div>
              </div>
            </div>
          </section>

          <section className="arc-card overflow-hidden rounded-3xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2.5">
                <h2 className="text-sm font-semibold text-white">Messages</h2>
                <span className="rounded-full bg-[#2EE59D]/15 px-2.5 py-0.5 font-mono text-xs font-medium text-[#6EE7B7]">
                  {messages.length}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setAutoPoll((v) => !v)}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 font-mono text-xs text-zinc-300 transition hover:text-white"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      autoPoll ? "animate-pulse bg-[#2EE59D]" : "bg-zinc-600"
                    }`}
                  />
                  <span>{autoPoll ? `Auto: ${countdown}s` : "Auto: Off"}</span>
                </button>
              </div>
            </div>

            {selectedMessage ? (
              <div className="p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
                  <div>
                    <button
                      type="button"
                      onClick={() => setSelectedMessage(null)}
                      className="mb-2.5 inline-flex items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1 text-xs font-medium text-zinc-300 transition hover:text-white"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Back to Inbox
                    </button>
                    <h3 className="text-lg font-semibold text-white">{selectedMessage.subject}</h3>
                    <p className="mt-1 font-mono text-xs text-zinc-400">
                      {selectedMessage.sender_name} &lt;{selectedMessage.sender}&gt; •{" "}
                      {selectedMessage.received_at}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedMessage.otp_code && (
                      <button
                        type="button"
                        onClick={(e) => copyOtp(e, selectedMessage.otp_code, "detail")}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#2EE59D]/40 bg-[#2EE59D]/15 px-3 py-1.5 font-mono text-xs font-semibold text-[#6EE7B7] transition hover:bg-[#2EE59D]/25"
                      >
                        <Terminal className="h-3.5 w-3.5" />
                        {copiedOtpId === "detail" ? "Copied OTP!" : `OTP: ${selectedMessage.otp_code}`}
                      </button>
                    )}

                    <div className="flex rounded-full border border-white/[0.1] bg-[#07080a] p-0.5 font-mono text-[11px]">
                      <button
                        type="button"
                        onClick={() => setViewMode("html")}
                        className={`rounded-full px-3 py-1 transition ${
                          viewMode === "html" ? "bg-white/[0.12] text-white" : "text-zinc-400"
                        }`}
                      >
                        HTML
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("text")}
                        className={`rounded-full px-3 py-1 transition ${
                          viewMode === "text" ? "bg-white/[0.12] text-white" : "text-zinc-400"
                        }`}
                      >
                        Text
                      </button>
                    </div>

                    {viewMode === "html" && (
                      <button
                        type="button"
                        onClick={() => setHtmlTheme((t) => (t === "dark" ? "light" : "dark"))}
                        className="rounded-full border border-white/[0.1] bg-[#07080a] px-3 py-1 font-mono text-[11px] text-zinc-300 transition hover:border-white/25 hover:text-white"
                      >
                        {htmlTheme === "dark" ? "Paper View" : "Dark View"}
                      </button>
                    )}
                  </div>
                </div>

                {detailLoading ? (
                  <div className="py-12 text-center text-sm text-zinc-400">Loading message...</div>
                ) : viewMode === "html" ? (
                  <iframe
                    title="Sanitized Email Preview"
                    sandbox=""
                    srcDoc={wrappedHtmlBody}
                    className={`min-h-[340px] w-full rounded-2xl border border-white/[0.08] ${
                      htmlTheme === "light" ? "bg-white" : "bg-[#07080a]"
                    }`}
                  />
                ) : (
                  <pre className="whitespace-pre-wrap rounded-2xl border border-white/[0.08] bg-[#07080a] p-4 font-mono text-xs leading-relaxed text-zinc-200">
                    {selectedMessage.text_body}
                  </pre>
                )}
              </div>
            ) : messages.length === 0 ? (
              <div className="flex min-h-[290px] flex-col items-center justify-center px-6 py-12 text-center">
                <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
                  <div className="absolute inset-0 rounded-full border border-[#2EE59D]/15 bg-[#2EE59D]/[0.04]" />
                  <div className="absolute inset-2.5 rounded-full border border-sky-400/20 bg-sky-400/[0.05]" />
                  <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl border border-[#2EE59D]/40 bg-[#2EE59D]/15 text-[#2EE59D] shadow-[0_0_24px_-4px_rgba(46,229,157,0.45)]">
                    <Mail className="h-5 w-5" />
                  </div>
                </div>

                <h3 className="text-base font-semibold text-white">
                  {pollingLoading ? "Scanning for mail..." : "Waiting for your first email"}
                </h3>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
                  Paste this address into the sign-up form that wants an email. New mail shows up here without a refresh.
                </p>

                <button
                  type="button"
                  onClick={copyAddressNow}
                  className="mt-4 rounded-full border border-dashed border-white/[0.16] bg-white/[0.03] px-4 py-1.5 font-mono text-xs text-zinc-300 transition hover:border-[#2EE59D]/45 hover:text-white"
                >
                  {inboxEmail}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openMessage(msg)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") openMessage(msg);
                    }}
                    className="group flex cursor-pointer items-center justify-between gap-4 px-5 py-4 transition hover:bg-white/[0.025] sm:px-6"
                  >
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2EE59D]/25 bg-[#2EE59D]/10 text-xs font-semibold text-[#6EE7B7]">
                        {(msg.sender_name || msg.sender || "M").slice(0, 1).toUpperCase()}
                        {!msg.is_read && (
                          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#080a0f] bg-[#2EE59D]" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="truncate text-sm font-semibold text-zinc-100 group-hover:text-white">
                          {msg.subject}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-zinc-400">
                          <span className="truncate">
                            {msg.sender_name ? `${msg.sender_name} <${msg.sender}>` : msg.sender}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                            <Clock className="h-3 w-3" />
                            {formatRelativeTime(msg.received_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      {msg.otp_code && (
                        <button
                          type="button"
                          onClick={(e) => copyOtp(e, msg.otp_code, msg.id)}
                          className="rounded-full border border-[#2EE59D]/35 bg-[#2EE59D]/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#6EE7B7] transition hover:bg-[#2EE59D]/25"
                        >
                          {copiedOtpId === msg.id ? "Copied" : msg.otp_code}
                        </button>
                      )}
                      <ChevronRight className="h-4 w-4 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      <NewInboxModal
        open={modalOpen}
        onClose={closeModal}
        customDomains={customDomains}
        selectedDomain={selectedDomain}
        onSelectDomain={setSelectedDomain}
        onOpenCustom={handleOpenCustom}
        onGenerateRandom={handleGenerateRandom}
        history={history}
        onSelectHistory={handleSelectHistory}
        busyCustom={busyCustom}
        busyRandom={busyRandom}
        errorText={customError}
        onClearError={() => setCustomError("")}
      />

      <BurnInboxModal
        open={burnOpen}
        email={inboxEmail}
        busy={burning}
        onClose={() => setBurnOpen(false)}
        onBurnMessages={handleBurnMessages}
        onDestroyMailbox={handleDestroyMailbox}
      />
    </>
  );
}
