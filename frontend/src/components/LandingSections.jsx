import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  EyeOff,
  FileText,
  Gamepad2,
  Inbox,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Newspaper,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";

const HOW_STEPS = [
  {
    num: "01",
    title: "Choose an address",
    desc: "Pick any custom handle on our 24h domain or generate an unguessable random address in one click.",
    icon: Sparkles,
  },
  {
    num: "02",
    title: "Paste it into the form",
    desc: "Use it anywhere a site demands an email—gatekeepers, trials, or downloads—without exposing your real inbox.",
    icon: Mail,
  },
  {
    num: "03",
    title: "Read it, then it's deleted",
    desc: "Messages and extracted OTP codes stream into your inbox live and automatically expire after 24 hours.",
    icon: Trash2,
  },
];

const USE_CASES = [
  { title: "Sign-up forms", desc: "Bypass email walls before checking out a site.", icon: UserCheck },
  { title: "Free trials", desc: "Test products cleanly without marketing follow-ups.", icon: Sparkles },
  { title: "App testing", desc: "QA signup flows and password resets fast.", icon: Terminal },
  { title: "Reddit & social", desc: "Create secondary accounts without spam.", icon: MessageCircle },
  { title: "Discord & bots", desc: "Verify test servers and webhook bots safely.", icon: Gamepad2 },
  { title: "Newsletters", desc: "Read gated issues without cluttering work mail.", icon: Newspaper },
  { title: "PDF downloads", desc: "Grab whitepapers and assets instantly.", icon: FileText },
  { title: "Forums", desc: "Register on one-off communities safely.", icon: Inbox },
];

const FEATURES = [
  {
    title: "Custom and random addresses",
    desc: "Claim any handle like devtest@mail.vaishnav.fun or create a high-entropy two-word address.",
    icon: Sparkles,
  },
  {
    title: "Live inbox",
    desc: "Polls automatically every 15 seconds with unread counters, Dark/Paper HTML preview, and cURL access.",
    icon: RefreshCw,
  },
  {
    title: "OTP auto-detection",
    desc: "Verification codes are extracted straight from incoming subjects and bodies for one-click copy.",
    icon: KeyRound,
  },
  {
    title: "Deleted after 24 hours",
    desc: "Every custom mailbox and all received emails automatically purge once the 24-hour TTL expires.",
    icon: Clock,
  },
  {
    title: "No account",
    desc: "Zero signup, zero passwords, and zero tracking profiles—open an inbox directly from any browser.",
    icon: EyeOff,
  },
  {
    title: "Receive-only by design",
    desc: "HTML emails are sanitized and sandboxed inside isolated iframes so scripts never execute.",
    icon: ShieldCheck,
  },
];

const FAQS = [
  {
    q: "How long does an ArcMail inbox stay active?",
    a: "Every custom-domain mailbox stays open for 24 hours (86,400 seconds). Once the countdown hits zero, the address and all stored messages are automatically deleted.",
  },
  {
    q: "Can anyone read my custom address?",
    a: "Yes. Custom names like alex@mail.vaishnav.fun can be opened by anyone who types that exact name. If you need privacy, always click 'Generate a random address' for an unguessable handle.",
  },
  {
    q: "What happens when I click Burn?",
    a: "Burning immediately wipes every message stored in that inbox while leaving the address open for the rest of its 24-hour window—or you can delete the mailbox completely and start fresh.",
  },
  {
    q: "Can I still use Mail.tm or GuerrillaMail domains?",
    a: "Yes. Inside the New Inbox modal, expand 'Need Mail.tm or GuerrillaMail fallback domains?' anytime to provision @euploading.com, @sharklasers.com, or @grr.la addresses.",
  },
  {
    q: "Do you support API automation and SMS OTPs?",
    a: "Yes. Visit API Docs for zero-key REST endpoints (/api/v1/email/*) and Temp SMS (/sms) for active virtual verification phone numbers.",
  },
  {
    q: "Is an account or API key required?",
    a: "No signup or key is required. Open an inbox directly in the UI or call the REST API right away.",
  },
];

export default function LandingSections({
  primaryDomain,
  customDomains,
  selectedDomain,
  onSelectDomain,
  onOpenModal,
  onOpenCustom,
  onGenerateRandom,
  onSelectHistory,
  history,
  busyCustom,
  busyRandom,
  bottomError,
  onClearBottomError,
}) {
  const [bottomHandle, setBottomHandle] = useState("");
  const [openFaq, setOpenFaq] = useState(0);

  const submitBottom = (e) => {
    e.preventDefault();
    onOpenCustom(bottomHandle, selectedDomain);
  };

  return (
    <div className="animate-arc-in space-y-16 pb-4">
      <section className="relative pt-2 sm:pt-4">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#2EE59D]/30 bg-[#2EE59D]/10 px-3.5 py-1 font-mono text-[11px] font-medium uppercase tracking-widest text-[#6EE7B7]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2EE59D] shadow-[0_0_8px_#2EE59D]" />
              Disposable Email · No Signup
            </div>

            <h1 className="text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl">
              Disposable email that just works.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-zinc-400">
              Free 24-hour disposable email on{" "}
              <span className="font-mono text-zinc-200">@{primaryDomain}</span>, no signup. Type any name you like, or generate a random address nobody will guess. Every message is deleted 24 hours after arrival.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenModal}
                className="arc-btn-white-glow px-6 py-3"
              >
                <span>Get a free inbox</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <a href="#how-it-works" className="arc-btn-dark px-5 py-3">
                How it works
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 font-mono text-xs text-zinc-400">
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2EE59D]" />
                No signup
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                Free
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#2EE59D]" />
                Deleted after 24h
              </span>
            </div>

            {history.length > 0 && (
              <div className="pt-2">
                <div className="mb-2 font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  Resume active inbox
                </div>
                <div className="flex flex-wrap gap-2">
                  {history.slice(0, 3).map((item) => (
                    <button
                      key={item.email}
                      type="button"
                      onClick={() => onSelectHistory(item)}
                      className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 font-mono text-xs text-zinc-200 transition hover:border-[#2EE59D]/45 hover:bg-[#2EE59D]/10 hover:text-white"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#2EE59D]" />
                      <span>{item.email}</span>
                      <ArrowRight className="h-3 w-3 text-zinc-400" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="arc-card relative overflow-hidden rounded-3xl p-6">
              <div className="mb-4 flex items-center justify-between">
                <span className="font-mono text-[11px] uppercase tracking-widest text-zinc-400">
                  Instant Preview
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2EE59D]/30 bg-[#2EE59D]/10 px-2.5 py-0.5 font-mono text-[10px] text-[#6EE7B7]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2EE59D]" />
                  24H TTL
                </span>
              </div>

              <div className="arc-input-box rounded-2xl p-4">
                <div className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  Your Address
                </div>
                <div className="mt-1 break-all font-mono text-xs font-medium text-white sm:text-[13px]">
                  kavelo-miratu-482910<span className="text-zinc-500">@{primaryDomain}</span>
                </div>
                <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full w-11/12 rounded-full bg-gradient-to-r from-[#2EE59D] to-sky-400" />
                </div>
                <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-zinc-400">
                  <span>Closes in 23h 59m</span>
                  <span className="text-[#6EE7B7]">Auto OTP sync</span>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">
                      Verify your signup
                    </div>
                    <div className="truncate font-mono text-[11px] text-zinc-400">
                      auth@service.io • just now
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full border border-[#2EE59D]/35 bg-[#2EE59D]/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#6EE7B7]">
                    739204
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onGenerateRandom("custom_24h")}
                  disabled={busyRandom}
                  className="arc-btn-dark w-full text-xs"
                >
                  <RefreshCw className={`h-3.5 w-3.5 text-[#2EE59D] ${busyRandom ? "animate-spin" : ""}`} />
                  <span>{busyRandom ? "Creating random inbox..." : "Try a random 24h inbox now"}</span>
                </button>

                {bottomError && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{bottomError}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-28 space-y-6">
        <div className="space-y-2">
          <div className="font-mono text-[11px] uppercase tracking-widest text-sky-400">
            How it works
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Using a disposable address takes three steps.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {HOW_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.num} className="arc-card flex flex-col justify-between rounded-3xl p-6">
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <span className="rounded-full border border-[#2EE59D]/30 bg-[#2EE59D]/12 px-2.5 py-0.5 font-mono text-xs font-semibold text-[#6EE7B7]">
                      {step.num}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.03] text-sky-400">
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <h3 className="text-base font-semibold text-white">{step.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-400">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-6">
        <div className="space-y-2">
          <div className="font-mono text-[11px] uppercase tracking-widest text-[#2EE59D]">
            Use Cases
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Where people use a disposable address
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {USE_CASES.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="arc-card rounded-2xl p-4">
                <div className="mb-2.5 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-[#2EE59D]">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-6">
        <div className="space-y-2">
          <div className="font-mono text-[11px] uppercase tracking-widest text-sky-400">
            Features
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            What each inbox can do
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div key={feat.title} className="arc-card rounded-3xl p-5">
                <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-400/10 text-sky-300">
                  <Icon className="h-4 w-4" />
                </div>
                <h3 className="text-base font-semibold text-white">{feat.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{feat.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="arc-card relative overflow-hidden rounded-3xl border-amber-400/25 p-6 sm:p-8">
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
          <div className="space-y-3 md:col-span-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-amber-300">
              <Lock className="h-3 w-3" />
              A note on privacy
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Anyone who types your custom name can read that inbox.
            </h2>
            <p className="text-sm leading-relaxed text-zinc-400">
              Custom handles like <span className="font-mono text-zinc-200">alex@{primaryDomain}</span> are open to anyone who guesses that exact name. Generate a random address whenever you do not want anyone else reading the mail.
            </p>
          </div>
          <div className="flex md:col-span-4 md:justify-end">
            <button
              type="button"
              onClick={() => onGenerateRandom("custom_24h")}
              disabled={busyRandom}
              className="arc-btn-white-glow w-full md:w-auto"
            >
              <span>{busyRandom ? "Generating..." : "Generate a random address"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      <section id="faq" className="scroll-mt-28 space-y-5">
        <div className="space-y-2">
          <div className="font-mono text-[11px] uppercase tracking-widest text-[#2EE59D]">
            FAQ
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Common questions about disposable email
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="arc-card rounded-2xl">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-semibold text-white sm:text-base">{item.q}</span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.04] text-zinc-300">
                    {isOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  </span>
                </button>
                {isOpen && (
                  <div className="border-t border-white/[0.06] px-5 pb-4 pt-3 text-sm leading-relaxed text-zinc-400">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="arc-card rounded-3xl p-6 sm:p-8">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-5">
            <h2 className="text-2xl font-bold tracking-tight text-white">
              Need a throwaway address right now?
            </h2>
            <p className="text-sm text-zinc-400">
              Type a custom name or grab an instant random mailbox valid for 24 hours.
            </p>
          </div>

          <form onSubmit={submitBottom} className="space-y-2.5 lg:col-span-7">
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="arc-input-box flex min-w-0 flex-1 items-center rounded-2xl px-3.5 py-2.5 focus-within:border-[#2EE59D]/50">
                <input
                  type="text"
                  value={bottomHandle}
                  onChange={(e) => {
                    setBottomHandle(e.target.value);
                    if (bottomError) onClearBottomError();
                  }}
                  placeholder="Pick your address"
                  aria-label="Pick your disposable email address"
                  maxLength={48}
                  className="min-w-0 flex-1 bg-transparent font-mono text-sm text-white placeholder-zinc-500 outline-none"
                />
                {customDomains.length > 1 ? (
                  <select
                    value={selectedDomain}
                    onChange={(e) => onSelectDomain(e.target.value)}
                    aria-label="Select custom domain"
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

              <button
                type="submit"
                disabled={busyCustom || busyRandom}
                className="arc-btn-white-glow shrink-0 px-5 py-2.5"
              >
                <span>{busyCustom ? "Opening..." : "Open inbox"}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {bottomError && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{bottomError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => onGenerateRandom("custom_24h")}
                disabled={busyCustom || busyRandom}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6EE7B7] transition hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busyRandom ? "animate-spin" : ""}`} />
                <span>Generate a random address instead</span>
              </button>
              <span className="font-mono text-[11px] text-zinc-500">Auto-deletes after 24h</span>
            </div>
          </form>
        </div>
      </section>
    </div>
  );
}
