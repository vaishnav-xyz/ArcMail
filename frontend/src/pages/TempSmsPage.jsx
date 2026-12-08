import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  FlaskConical,
  Globe,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import CopyChip from "../components/CopyChip";
import { apiRequest } from "../lib/api";

const COUNTRY_OPTIONS = [
  { code: "ALL", name: "Random (Any Country)", dial: "Any" },
  { code: "GB", name: "United Kingdom", dial: "+44" },
  { code: "FI", name: "Finland", dial: "+358" },
  { code: "NL", name: "Netherlands", dial: "+31" },
];

const SMS_HISTORY_KEY = "arcmail_sms_history_v1";
const POLL_SECONDS = 15;

export default function TempSmsPage() {
  const [activeInfo, setActiveInfo] = useState({
    number: "",
    country: "ALL",
    country_name: "Any Carrier",
    carrier: "",
  });
  const [selectedCountry, setSelectedCountry] = useState("ALL");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [generating, setGenerating] = useState(true);
  const [history, setHistory] = useState(() => {
    try {
      const saved = localStorage.getItem(SMS_HISTORY_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [messages, setMessages] = useState([]);
  const [polling, setPolling] = useState(false);
  const [autoPoll, setAutoPoll] = useState(true);
  const [countdown, setCountdown] = useState(POLL_SECONDS);
  const [simulating, setSimulating] = useState(false);
  const [copiedOtpId, setCopiedOtpId] = useState(null);

  const persistHistory = (next) => {
    setHistory(next);
    try {
      localStorage.setItem(SMS_HISTORY_KEY, JSON.stringify(next));
    } catch {
    }
  };

  const fetchSmsMessages = useCallback(async (num) => {
    if (!num) return;
    setPolling(true);
    try {
      const res = await apiRequest(`/api/v1/sms/${encodeURIComponent(num)}/messages`);
      if (res.ok && res.data?.success) {
        setMessages(res.data.messages || []);
      }
    } finally {
      setPolling(false);
      setCountdown(POLL_SECONDS);
    }
  }, []);

  const generateNumber = useCallback(
    async (countryOverride) => {
      setGenerating(true);
      const targetCountry = countryOverride ?? selectedCountry;
      try {
        const body = targetCountry === "ALL" ? {} : { country: targetCountry };
        const res = await apiRequest("/api/v1/sms/generate", {
          method: "POST",
          body: JSON.stringify(body),
        });
        if (res.ok && res.data?.number) {
          const info = {
            number: res.data.number,
            country: res.data.country,
            country_name: res.data.country_name,
            carrier: res.data.carrier,
          };
          setActiveInfo(info);
          setMessages([]);
          setHistory((prev) => {
            const next = [
              { ...info, createdAt: new Date().toISOString() },
              ...prev.filter((i) => i.number !== info.number),
            ].slice(0, 12);
            try {
              localStorage.setItem(SMS_HISTORY_KEY, JSON.stringify(next));
            } catch {
            }
            return next;
          });
          fetchSmsMessages(info.number);
        }
      } finally {
        setGenerating(false);
      }
    },
    [selectedCountry, fetchSmsMessages]
  );

  useEffect(() => {
    generateNumber("ALL");
  }, []);

  useEffect(() => {
    if (!autoPoll || !activeInfo.number) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchSmsMessages(activeInfo.number);
          return POLL_SECONDS;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [autoPoll, activeInfo.number, fetchSmsMessages]);

  const handleSimulateSms = async () => {
    if (!activeInfo.number || simulating) return;
    setSimulating(true);
    try {
      const res = await apiRequest(
        `/api/v1/sms/${encodeURIComponent(activeInfo.number)}/simulate`,
        {
          method: "POST",
          body: JSON.stringify({ sender: "ArcAuth" }),
        }
      );
      if (res.ok) {
        await fetchSmsMessages(activeInfo.number);
      }
    } finally {
      setSimulating(false);
    }
  };

  const copyOtp = async (otp, id) => {
    try {
      await navigator.clipboard.writeText(otp);
      setCopiedOtpId(id);
      setTimeout(() => setCopiedOtpId(null), 1500);
    } catch {
    }
  };

  const curlCommand = useMemo(() => {
    const origin = "https://arcmail.vaishnav.fun";
    return `curl -s "${origin}/api/v1/sms/${encodeURIComponent(activeInfo.number || "+447000000000")}/messages"`;
  }, [activeInfo.number]);

  return (
    <div className="animate-arc-in space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-widest text-sky-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#2EE59D] shadow-[0_0_8px_#2EE59D]" />
            Live SMS Routing
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Virtual SMS Numbers
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Grab an active public line across the UK, Finland, or Netherlands to catch verification texts on the fly.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 self-start rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 font-mono text-[11px] text-sky-200 sm:self-end">
          <Globe className="h-3 w-3 text-[#2EE59D]" />
          {activeInfo.country_name}
        </span>
      </div>

      <section className="arc-card rounded-3xl p-5 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="h-1.5 w-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38BDF8]" />
            <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-300">
              Active Cellular Line
            </span>
            {activeInfo.carrier && (
              <span className="rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] text-emerald-300">
                {activeInfo.carrier}
              </span>
            )}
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
            aria-label="Active temporary phone number"
            value={generating ? "Allocating active line..." : activeInfo.number}
            onClick={(e) => e.target.select()}
            className="w-full select-all bg-transparent font-mono text-sm text-white outline-none sm:text-[15px]"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => generateNumber()}
              disabled={generating}
              className="arc-btn-white-glow"
            >
              <Plus className="h-4 w-4" />
              {generating ? "Allocating..." : "New Number"}
            </button>

            <CopyChip
              value={activeInfo.number}
              label="Copy Number"
              copiedLabel="Copied"
              disabled={generating || !activeInfo.number}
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

          <button
            type="button"
            onClick={handleSimulateSms}
            disabled={generating || simulating || !activeInfo.number}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-3.5 py-2 font-mono text-xs text-emerald-300 transition hover:border-emerald-400/50 hover:text-white disabled:opacity-45"
          >
            <FlaskConical className="h-3.5 w-3.5 text-[#2EE59D]" />
            <span>{simulating ? "Sending..." : "Test SMS"}</span>
          </button>
        </div>

        {settingsOpen && (
          <div className="mt-5 space-y-5 border-t border-white/[0.08] pt-5">
            <div>
              <span className="mb-3 block font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-400">
                Carrier Gateway
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {COUNTRY_OPTIONS.map((c) => {
                  const active = selectedCountry === c.code;
                  return (
                    <button
                      key={c.code}
                      type="button"
                      onClick={() => {
                        setSelectedCountry(c.code);
                        generateNumber(c.code);
                      }}
                      className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition ${
                        active
                          ? "border-[#2EE59D]/40 bg-[#2EE59D]/10 text-white"
                          : "border-white/[0.07] bg-white/[0.02] text-zinc-300 hover:border-white/[0.15]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-medium">{c.name}</div>
                        <div className="font-mono text-[10px] text-zinc-400">{c.dial}</div>
                      </div>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#2EE59D]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="font-mono text-[11px] font-medium uppercase tracking-widest text-zinc-400">
                  Recent Cellular Numbers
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
                <p className="text-xs text-zinc-500">No recent numbers recorded yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {history.map((item) => {
                    const isCurrent = item.number === activeInfo.number;
                    return (
                      <button
                        key={item.number}
                        type="button"
                        onClick={() => {
                          setActiveInfo(item);
                          fetchSmsMessages(item.number);
                        }}
                        className={`rounded-full border px-3 py-1 font-mono text-xs transition ${
                          isCurrent
                            ? "border-[#2EE59D]/45 bg-[#2EE59D]/12 text-[#6EE7B7]"
                            : "border-white/[0.08] bg-white/[0.03] text-zinc-300 hover:border-white/20"
                        }`}
                      >
                        {item.number}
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
            <h2 className="text-sm font-semibold text-white">SMS Inbox</h2>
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
              onClick={() => fetchSmsMessages(activeInfo.number)}
              disabled={polling || !activeInfo.number}
              aria-label="Refresh SMS inbox"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-zinc-400 transition hover:border-white/20 hover:text-white disabled:opacity-45"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${polling ? "animate-spin text-[#2EE59D]" : ""}`} />
            </button>
          </div>
        </div>

        {messages.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-white">
              {polling ? "Checking line..." : "No texts received yet"}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Messages sent to this number stream in automatically every 15 seconds.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs text-zinc-400">
                    <span className="font-semibold text-white">{msg.sender}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                      <Clock className="h-3 w-3" />
                      {msg.received_at}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-200">{msg.text}</p>
                </div>

                {msg.otp_code && (
                  <button
                    type="button"
                    onClick={() => copyOtp(msg.otp_code, msg.id)}
                    className="self-start rounded-full border border-[#2EE59D]/35 bg-[#2EE59D]/12 px-3 py-1 font-mono text-xs font-semibold text-[#6EE7B7] transition hover:bg-[#2EE59D]/25 sm:self-center"
                  >
                    {copiedOtpId === msg.id ? "Copied" : msg.otp_code}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
