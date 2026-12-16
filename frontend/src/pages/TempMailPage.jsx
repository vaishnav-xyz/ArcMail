import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  FlaskConical,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import CopyChip from "../components/CopyChip";
import { apiRequest } from "../lib/api";

const RELAY_RULES = [
  {
    key: "mailtm",
    title: "Mail.tm Live",
    subtitle: "Private JWT mailbox (@euploading.com & live domains)",
  },
  {
    key: "sharklasers",
    title: "SharkLasers",
    subtitle: "GuerrillaMail @sharklasers.com (upstream may strip short subjects)",
  },
  {
    key: "guerrilla",
    title: "GuerrillaMail",
    subtitle: "GuerrillaMail @guerrillamailblock.com",
  },
  {
    key: "grr_la",
    title: "Grr.la / Pokemail",
    subtitle: "GuerrillaMail @grr.la & @pokemail.net",
  },
];

const HISTORY_KEY = "arcmail_email_history_v1";
const POLL_SECONDS = 15;

function formatRemainingTtl(expiresAtIso, nowMs) {
  if (!expiresAtIso) return "";
  const target = new Date(expiresAtIso).getTime();
  if (Number.isNaN(target)) return "";
  const diffSec = Math.floor((target - nowMs) / 1000);
  if (diffSec <= 0) return "Expired";
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m left`;
  if (mins > 0) return `${mins}m left`;
  return `${diffSec}s left`;
}

export default function TempMailPage() {
  const [customDomains, setCustomDomains] = useState(["mail.vaishnav.fun"]);
  const [selectedDomain, setSelectedDomain] = useState("mail.vaishnav.fun");
  const [customHandle, setCustomHandle] = useState("");
  const [customError, setCustomError] = useState("");

  const [activeEmail, setActiveEmail] = useState("");
  const [provider, setProvider] = useState("mail.vaishnav.fun");
  const [activeMode, setActiveMode] = useState("custom_24h");
  const [expiresAt, setExpiresAt] = useState(null);
  const [generating, setGenerating] = useState(true);
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [burning, setBurning] = useState(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedRules, setSelectedRules] = useState(["custom_24h"]);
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

  const rules = useMemo(() => {
    const primaryDomain = customDomains[0] || "mail.vaishnav.fun";
    return [
      {
        key: "custom_24h",
        title: `@${primaryDomain} (24h)`,
        subtitle: "Custom 24-hour disposable mailbox on your domain",
      },
      ...RELAY_RULES,
    ];
  }, [customDomains]);

  const persistHistory = useCallback((next) => {
    setHistory(next);
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
    } catch {
    }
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

  const generateAddress = useCallback(
    async (rulesOverride) => {
      setGenerating(true);
      setCustomError("");
      setSelectedMessage(null);
      const rulesToUse = rulesOverride || selectedRules;
      try {
        const payload =
          rulesToUse.length === rules.length ? {} : { options: rulesToUse };
        const res = await apiRequest("/api/v1/email/generate", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        if (res.ok && res.data?.email) {
          setActiveEmail(res.data.email);
          setProvider(res.data.provider || "mail.vaishnav.fun");
          setActiveMode(res.data.mode || "custom_24h");
          setExpiresAt(res.data.expires_at || null);
          setMessages([]);
          pushHistory(
            res.data.email,
            res.data.provider || "mail.vaishnav.fun",
            res.data.mode,
            res.data.expires_at
          );
          fetchMessages(res.data.email);
        }
      } finally {
        setGenerating(false);
      }
    },
    [selectedRules, rules.length, pushHistory, fetchMessages]
  );

  const handleCreateCustom = async (e) => {
    e.preventDefault();
    const cleaned = customHandle.trim().toLowerCase();
    setCustomError("");
    if (!cleaned) {
      setCustomError("Enter a custom username first (e.g. alex or dev-test).");
      return;
    }
    setCreatingCustom(true);
    setSelectedMessage(null);
    try {
      const res = await apiRequest("/api/v1/email/generate", {
        method: "POST",
        body: JSON.stringify({
          username: cleaned,
          domain: selectedDomain,
        }),
      });
      if (res.ok && res.data?.email) {
        setActiveEmail(res.data.email);
        setProvider(res.data.provider || selectedDomain);
        setActiveMode(res.data.mode || "custom_24h");
        setExpiresAt(res.data.expires_at || null);
        setMessages([]);
        setCustomHandle("");
        pushHistory(
          res.data.email,
          res.data.provider || selectedDomain,
          res.data.mode || "custom_24h",
          res.data.expires_at
        );
        fetchMessages(res.data.email);
      } else {
        setCustomError(
          res.data?.error?.message || "Could not reserve this custom address."
        );
      }
    } finally {
      setCreatingCustom(false);
    }
  };

  const handleBurnInbox = async () => {
    if (!activeEmail || burning) return;
    setBurning(true);
    const burned = activeEmail;
    try {
      await apiRequest(`/api/v1/email/${encodeURIComponent(burned)}`, {
        method: "DELETE",
      });
      persistHistory(history.filter((item) => item.email !== burned));
      setSelectedMessage(null);
      setMessages([]);
      await generateAddress();
    } finally {
      setBurning(false);
    }
  };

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
    generateAddress(["custom_24h"]);
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!autoPoll || !activeEmail) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchMessages(activeEmail);
          return POLL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [autoPoll, activeEmail, fetchMessages]);

  const toggleRule = (key) => {
    setSelectedRules((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== key);
      }
      return [...prev, key];
    });
  };

  const openMessage = async (msg) => {
    setDetailLoading(true);
    setViewMode("html");
    try {
      const res = await apiRequest(
        `/api/v1/email/${encodeURIComponent(activeEmail)}/messages/${encodeURIComponent(msg.id)}`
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
    if (!activeEmail || simulating) return;
    setSimulating(true);
    try {
      const res = await apiRequest(
        `/api/v1/email/${encodeURIComponent(activeEmail)}/simulate`,
        {
          method: "POST",
          body: JSON.stringify({
            sender: "security@arc-verify.io",
            subject: "Verify your ArcMail session",
          }),
        }
      );
      if (res.ok) {
        await fetchMessages(activeEmail);
      }
    } finally {
      setSimulating(false);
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
    return `curl -s "${origin}/api/v1/email/${encodeURIComponent(activeEmail || `alex@${customDomains[0] || "mail.vaishnav.fun"}`)}/messages"`;
  }, [activeEmail, customDomains]);

  const wrappedHtmlBody = useMemo(() => {
    if (!selectedMessage?.html_body) return "";
    const isLight = htmlTheme === "light";
    const baseStyle = isLight
      ? `html,body{margin:0;padding:20px;background:#ffffff;color:#18181b;font-family:Inter,system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.6;word-break:break-word;} a{color:#059669;} img{max-width:100%;height:auto;border-radius:8px;}`
      : `html,body{margin:0;padding:20px;background:#07080a;color:#f4f4f5;font-family:Inter,system-ui,-apple-system,sans-serif;font-size:14px;line-height:1.65;word-break:break-word;} [style*="color:#000"],[style*="color: #000"],[style*="color:black"],[style*="color: black"],[style*="color:rgb(0"],[style*="color: rgb(0"],[style*="color:rgb(34"],[style*="color: rgb(34"],font[color]{color:#f4f4f5 !important;} a{color:#6ee7b7 !important;} img{max-width:100%;height:auto;border-radius:8px;} pre,code{background:#14171c;color:#e4e4e7;padding:2px 6px;border-radius:4px;}`;
    return `<!doctype html><html><head><meta charset="utf-8"/><style>${baseStyle}</style></head><body>${selectedMessage.html_body}</body></html>`;
  }, [selectedMessage, htmlTheme]);

  const allRulesEnabled = selectedRules.length === rules.length;
  const ttlText = useMemo(() => formatRemainingTtl(expiresAt, nowMs), [expiresAt, nowMs]);
  const isCustom24h = activeMode === "custom_24h" || customDomains.some((d) => activeEmail.toLowerCase().endsWith(`@${d}`));

  return (
    <div className="animate-arc-in space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-widest text-sky-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2EE59D] shadow-[0_0_8px_#2EE59D]" />
            24h Custom &amp; Instant Inbox
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Disposable Inbox
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Create a custom 24-hour <span className="font-mono text-zinc-200">@{customDomains[0]}</span> mailbox or spin up instant relay addresses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-end">
          {ttlText && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2EE59D]/30 bg-[#2EE59D]/10 px-3 py-1 font-mono text-[11px] text-[#6EE7B7]">
              <Clock className="h-3 w-3" />
              {isCustom24h ? `24h TTL • ${ttlText}` : ttlText}
            </span>
          )}
          <span className="rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 font-mono text-[11px] text-sky-200">
            relay: <strong className="text-[#2EE59D]">{provider}</strong>
          </span>
        </div>
      </div>

      <section className="arc-card rounded-3xl p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38BDF8]" />
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-300">
              Active Mailbox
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

        <div className="arc-input-box rounded-2xl px-4 py-3.5">
          <input
            type="text"
            readOnly
            aria-label="Active temporary email address"
            value={generating || creatingCustom ? "Provisioning mailbox..." : activeEmail}
            onClick={(e) => e.target.select()}
            className="w-full select-all bg-transparent font-mono text-sm text-white outline-none sm:text-[15px]"
          />
        </div>

        <form onSubmit={handleCreateCustom} className="mt-3 space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="arc-input-box flex min-w-0 flex-1 items-center rounded-2xl px-3.5 py-2.5">
              <input
                type="text"
                value={customHandle}
                onChange={(e) => {
                  setCustomHandle(e.target.value);
                  if (customError) setCustomError("");
                }}
                placeholder="Pick custom username (e.g. alex)"
                aria-label="Custom email username"
                maxLength={48}
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-white placeholder-zinc-500 outline-none sm:text-sm"
              />
              {customDomains.length > 1 ? (
                <select
                  value={selectedDomain}
                  onChange={(e) => setSelectedDomain(e.target.value)}
                  aria-label="Select custom domain"
                  className="ml-2 rounded-lg border border-white/[0.1] bg-[#0c0e13] px-2 py-1 font-mono text-xs text-[#6EE7B7] outline-none"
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

            <button
              type="submit"
              disabled={creatingCustom || generating}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#2EE59D]/35 bg-[#2EE59D]/15 px-4 py-2.5 font-mono text-xs font-medium text-[#6EE7B7] transition hover:border-[#2EE59D]/60 hover:bg-[#2EE59D]/25 hover:text-white disabled:opacity-45"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{creatingCustom ? "Creating..." : "Claim 24h Inbox"}</span>
            </button>
          </div>

          {customError && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{customError}</span>
            </div>
          )}
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => generateAddress()}
              disabled={generating || creatingCustom}
              className="arc-btn-white-glow"
            >
              <Plus className="h-4 w-4" />
              {generating ? "Creating..." : "Random Address"}
            </button>

            <CopyChip
              value={activeEmail}
              label="Copy Address"
              copiedLabel="Copied"
              disabled={generating || creatingCustom || !activeEmail}
              className="arc-btn-dark"
            />

            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              className={`arc-btn-dark ${
                settingsOpen ? "border-sky-400/40 bg-sky-400/10 text-white" : ""
              }`}
            >
              <SlidersHorizontal className="h-4 w-4 text-sky-400" />
              <span>Settings</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleBurnInbox}
              disabled={generating || burning || !activeEmail}
              title="Delete this inbox immediately"
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/25 bg-rose-400/10 px-3.5 py-2 font-mono text-xs text-rose-300 transition hover:border-rose-400/50 hover:text-white disabled:opacity-45"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>{burning ? "Burning..." : "Burn"}</span>
            </button>

            <button
              type="button"
              onClick={handleSimulate}
              disabled={generating || simulating || !activeEmail}
              title="Send a local test OTP email"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-2 font-mono text-xs text-emerald-300 transition hover:border-emerald-400/50 hover:text-white disabled:opacity-45"
            >
              <FlaskConical className="h-3.5 w-3.5 text-[#2EE59D]" />
              <span>{simulating ? "Sending..." : "Test OTP"}</span>
            </button>
          </div>
        </div>

        {settingsOpen && (
          <div className="mt-5 space-y-5 border-t border-white/[0.08] pt-5">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-400">
                    Mail Providers
                  </span>
                  <span className="rounded-full bg-[#2EE59D]/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#6EE7B7]">
                    {selectedRules.length}/{rules.length} active
                  </span>
                </div>

                {!allRulesEnabled && (
                  <button
                    type="button"
                    onClick={() => setSelectedRules(rules.map((r) => r.key))}
                    className="inline-flex items-center gap-1 text-xs text-zinc-400 transition hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Enable All
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {rules.map((rule) => {
                  const enabled = selectedRules.includes(rule.key);
                  return (
                    <button
                      key={rule.key}
                      type="button"
                      onClick={() => toggleRule(rule.key)}
                      className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition ${
                        enabled
                          ? "border-[#2EE59D]/35 bg-[#2EE59D]/[0.06]"
                          : "border-white/[0.06] bg-white/[0.015] opacity-60 hover:opacity-90"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white">{rule.title}</div>
                        <div className="truncate text-xs text-zinc-400">{rule.subtitle}</div>
                      </div>
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border ${
                          enabled
                            ? "border-[#2EE59D] bg-[#2EE59D] text-[#05140E]"
                            : "border-zinc-700 bg-transparent"
                        }`}
                      >
                        {enabled && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-400">
                  Recent Inboxes
                </span>
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => persistHistory([])}
                    className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear
                  </button>
                )}
              </div>

              {history.length === 0 ? (
                <p className="text-xs text-zinc-500">No recent inboxes recorded yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {history.map((item) => {
                    const isCurrent = item.email === activeEmail;
                    return (
                      <button
                        key={item.email}
                        type="button"
                        onClick={() => {
                          setActiveEmail(item.email);
                          setProvider(item.provider || "mail.vaishnav.fun");
                          setActiveMode(item.mode || "custom_24h");
                          setExpiresAt(item.expiresAt || null);
                          setSelectedMessage(null);
                          fetchMessages(item.email);
                        }}
                        className={`rounded-full border px-3 py-1 font-mono text-xs transition ${
                          isCurrent
                            ? "border-[#2EE59D]/45 bg-[#2EE59D]/12 text-[#6EE7B7]"
                            : "border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:border-white/20"
                        }`}
                      >
                        {item.email}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="arc-card overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-semibold text-white">Inbox</h2>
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

            <button
              type="button"
              onClick={() => fetchMessages(activeEmail)}
              disabled={pollingLoading || !activeEmail}
              aria-label="Refresh inbox"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-white/20 hover:text-white disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${pollingLoading ? "animate-spin text-[#2EE59D]" : ""}`} />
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
                className={`min-h-[320px] w-full rounded-2xl border border-white/[0.08] ${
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
          <div className="flex min-h-[240px] flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-white">
              {pollingLoading ? "Scanning for mail..." : "Nothing here yet"}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Drop this address into any signup form—new mail lands here automatically and expires after 24 hours.
            </p>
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
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2EE59D]/25 bg-[#2EE59D]/10 text-xs font-semibold text-[#6EE7B7]">
                    {(msg.sender_name || msg.sender || "M").slice(0, 1).toUpperCase()}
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
                        {msg.received_at}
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
  );
}
