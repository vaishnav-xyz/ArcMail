import React, { useMemo, useState } from "react";
import { Play, ShieldCheck } from "lucide-react";
import CopyChip from "../components/CopyChip";
import { apiRequest } from "../lib/api";

const SECTIONS = [
  { id: "console", label: "Live Console" },
  { id: "overview", label: "Overview" },
  { id: "email-api", label: "Email API" },
  { id: "sms-api", label: "SMS API" },
  { id: "errors", label: "Errors" },
  { id: "recipes", label: "Recipes" },
  { id: "rate-limits", label: "Rate Limits" },
  { id: "deployment", label: "Deployment" },
];

const EMAIL_STRATEGIES = [
  { id: "custom_24h", label: "Custom 24h Domain", desc: 'options: ["custom_24h"]', body: { options: ["custom_24h"] } },
  { id: "custom_user", label: "Custom Username (24h)", desc: 'username: "devtest", domain: "mail.vaishnav.fun"', body: { username: "devtest", domain: "mail.vaishnav.fun" } },
  { id: "auto", label: "Auto / Random", desc: "All live providers enabled", body: {} },
  { id: "custom", label: "Mail.tm Live", desc: "custom_domain: true", body: { custom_domain: true } },
];

const SMS_COUNTRIES = [
  { code: "ALL", label: "Random / Any", dial: "Any Live" },
  { code: "GB", label: "United Kingdom", dial: "+44" },
  { code: "FI", label: "Finland", dial: "+358" },
  { code: "NL", label: "Netherlands", dial: "+31" },
];

const LANGS = ["cURL", "JS", "Python", "Node"];

function buildSnippet(lang, baseUrl, path, method, body) {
  const fullUrl = `${baseUrl}${path}`;
  const hasBody = method !== "GET" && body && Object.keys(body).length > 0;
  const jsonBody = JSON.stringify(body || {});

  if (lang === "cURL") {
    if (method === "GET") return `curl -s "${fullUrl}"`;
    return `curl -s -X ${method} "${fullUrl}" \\\n  -H "Content-Type: application/json"${
      hasBody ? ` \\\n  -d '${jsonBody}'` : ""
    }`;
  }
  if (lang === "JS") {
    return `const res = await fetch("${fullUrl}", {\n  method: "${method}",${
      method !== "GET"
        ? `\n  headers: { "Content-Type": "application/json" },\n  body: JSON.stringify(${jsonBody}),`
        : ""
    }\n});\nconst data = await res.json();`;
  }
  if (lang === "Python") {
    if (method === "GET") {
      return `import httpx\n\nresp = httpx.get("${fullUrl}")\nprint(resp.json())`;
    }
    return `import httpx\n\nresp = httpx.${method.toLowerCase()}(\n    "${fullUrl}",\n    json=${jsonBody.replace(/true/g, "True").replace(/false/g, "False")},\n)\nprint(resp.json())`;
  }
  return `const axios = require("axios");\n\nconst { data } = await axios.${method.toLowerCase()}("${fullUrl}"${
    method !== "GET" ? `, ${jsonBody}` : ""
  });`;
}

function buildRecipe(lang, baseUrl) {
  if (lang === "cURL") {
    return `EMAIL=$(curl -s -X POST "${baseUrl}/api/v1/email/generate" | jq -r '.email')\ncurl -s "${baseUrl}/api/v1/email/$EMAIL/messages" | jq .`;
  }
  if (lang === "JS") {
    return `const base = "${baseUrl}/api/v1";\nconst { email } = await fetch(\`\${base}/email/generate\`, { method: "POST" }).then(r => r.json());\nconst inbox = await fetch(\`\${base}/email/\${encodeURIComponent(email)}/messages\`).then(r => r.json());\nconsole.log(inbox.messages[0]?.otp_code);`;
  }
  if (lang === "Python") {
    return `import time, httpx\n\nBASE = "${baseUrl}/api/v1"\nemail = httpx.post(f"{BASE}/email/generate").json()["email"]\n\nfor _ in range(12):\n    msgs = httpx.get(f"{BASE}/email/{email}/messages").json()["messages"]\n    if msgs:\n        print("OTP:", msgs[0]["otp_code"])\n        break\n    time.sleep(5)`;
  }
  return `const base = "${baseUrl}/api/v1";\nconst gen = await fetch(\`\${base}/email/generate\`, { method: "POST" }).then(r => r.json());\nconst inbox = await fetch(\`\${base}/email/\${encodeURIComponent(gen.email)}/messages\`).then(r => r.json());`;
}

export default function ApiDocsPage() {
  const [activeSection, setActiveSection] = useState("console");
  const [consoleTab, setConsoleTab] = useState("email");
  const [emailStrategy, setEmailStrategy] = useState("custom_24h");
  const [smsCountry, setSmsCountry] = useState("ALL");
  const [snippetLang, setSnippetLang] = useState("cURL");
  const [recipeLang, setRecipeLang] = useState("Python");
  const [running, setRunning] = useState(false);
  const [consoleResult, setConsoleResult] = useState(null);

  const origin = "https://arcmail.vaishnav.fun";

  const selectedEmailObj =
    EMAIL_STRATEGIES.find((s) => s.id === emailStrategy) || EMAIL_STRATEGIES[0];

  const activeEndpoint = useMemo(() => {
    if (consoleTab === "email") {
      return { method: "POST", path: "/api/v1/email/generate", body: selectedEmailObj.body };
    }
    if (consoleTab === "sms") {
      return {
        method: "POST",
        path: "/api/v1/sms/generate",
        body: smsCountry === "ALL" ? {} : { country: smsCountry },
      };
    }
    return { method: "GET", path: "/api/v1/email/options", body: null };
  }, [consoleTab, selectedEmailObj, smsCountry]);

  const syncedSnippet = useMemo(
    () =>
      buildSnippet(
        snippetLang,
        origin,
        activeEndpoint.path,
        activeEndpoint.method,
        activeEndpoint.body
      ),
    [snippetLang, activeEndpoint]
  );

  const runConsoleCall = async (overridePath, overrideMethod, overrideBody) => {
    setRunning(true);
    const path = overridePath || activeEndpoint.path;
    const method = overrideMethod || activeEndpoint.method;
    const body = overrideBody !== undefined ? overrideBody : activeEndpoint.body;
    try {
      const res = await apiRequest(path, {
        method,
        ...(method !== "GET" ? { body: JSON.stringify(body || {}) } : {}),
      });
      setConsoleResult({
        path,
        method,
        status: res.status,
        ok: res.ok,
        latencyMs: res.latencyMs,
        payload: res.data,
      });
    } finally {
      setRunning(false);
    }
  };

  const scrollToSection = (id) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="animate-arc-in space-y-6">
      <div className="space-y-2.5">
        <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-gradient-to-r from-sky-400/10 to-emerald-400/10 px-3 py-1 font-mono text-[11px] text-sky-200">
          <ShieldCheck className="h-3.5 w-3.5 text-[#2EE59D]" />
          <span>ArcMail REST API • Zero-Key Access</span>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
          API Reference &amp; Playground
        </h1>
        <p className="text-sm text-zinc-400">
          Programmatically spin up throwaway inboxes, allocate live SMS lines, and parse incoming OTP codes in seconds.
        </p>
      </div>

      <div className="sticky top-20 z-30 flex items-center gap-1 overflow-x-auto rounded-full border border-white/[0.1] bg-[#0E131D]/85 p-1.5 backdrop-blur-xl">
        {SECTIONS.map((s) => {
          const active = activeSection === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => scrollToSection(s.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "bg-gradient-to-r from-sky-500/20 to-emerald-400/15 text-white"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200"
              }`}
            >
              {s.label}
            </button>
          );
        })}
      </div>

      <section id="console" className="arc-card scroll-mt-36 rounded-3xl p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Live Interactive Console</h2>
            <p className="text-xs text-zinc-400">
              Test live endpoints directly against your running ArcMail backend.
            </p>
          </div>
          <div className="flex rounded-full border border-white/[0.1] bg-[#07080a] p-1 text-xs font-medium">
            {[
              { id: "email", label: "Email Tester" },
              { id: "sms", label: "SMS Tester" },
              { id: "meta", label: "Options & Meta" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setConsoleTab(tab.id);
                  setConsoleResult(null);
                }}
                className={`rounded-full px-3 py-1 transition ${
                  consoleTab === tab.id ? "bg-[#2EE59D]/15 text-[#6EE7B7]" : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {consoleTab === "email" && (
          <div className="mb-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {EMAIL_STRATEGIES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setEmailStrategy(s.id)}
                className={`rounded-2xl border p-3.5 text-left transition ${
                  emailStrategy === s.id
                    ? "border-[#2EE59D]/40 bg-[#2EE59D]/10"
                    : "border-white/[0.07] bg-white/[0.02] hover:border-white/[0.14]"
                }`}
              >
                <div className="text-sm font-medium text-white">{s.label}</div>
                <div className="mt-0.5 font-mono text-[11px] text-zinc-400">{s.desc}</div>
              </button>
            ))}
          </div>
        )}

        {consoleTab === "sms" && (
          <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {SMS_COUNTRIES.map((c) => (
              <button
                key={c.code}
                type="button"
                onClick={() => setSmsCountry(c.code)}
                className={`rounded-2xl border p-3 text-left transition ${
                  smsCountry === c.code
                    ? "border-[#2EE59D]/40 bg-[#2EE59D]/10"
                    : "border-white/[0.07] bg-white/[0.02] hover:border-white/[0.14]"
                }`}
              >
                <div className="font-mono text-xs font-semibold text-white">{c.code}</div>
                <div className="text-[11px] text-zinc-400">
                  {c.label} ({c.dial})
                </div>
              </button>
            ))}
          </div>
        )}

        {consoleTab === "meta" && (
          <div className="mb-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => runConsoleCall("/api/v1/email/options", "GET", null)}
              className="arc-btn-dark font-mono text-xs"
            >
              GET /email/options
            </button>
            <button
              type="button"
              onClick={() => runConsoleCall("/api/v1/sms/countries", "GET", null)}
              className="arc-btn-dark font-mono text-xs"
            >
              GET /sms/countries
            </button>
            <button
              type="button"
              onClick={() => runConsoleCall("/api/v1/health", "GET", null)}
              className="arc-btn-dark font-mono text-xs"
            >
              GET /health
            </button>
          </div>
        )}

        {consoleTab !== "meta" && (
          <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#07080a] p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-2.5 font-mono text-xs">
              <span className="rounded-md bg-sky-500/15 px-2 py-1 font-semibold text-sky-300">
                {activeEndpoint.method}
              </span>
              <span className="truncate text-zinc-200">{activeEndpoint.path}</span>
            </div>
            <button
              type="button"
              onClick={() => runConsoleCall()}
              disabled={running}
              className="arc-btn-white-glow py-2 text-xs"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {running ? "Running..." : "Run API Call"}
            </button>
          </div>
        )}

        {consoleResult && (
          <div className="mb-5 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#07080a]">
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2 font-mono text-xs">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 font-semibold ${
                    consoleResult.ok
                      ? "bg-[#2EE59D]/15 text-[#6EE7B7]"
                      : "bg-rose-500/15 text-rose-400"
                  }`}
                >
                  {consoleResult.status} {consoleResult.ok ? "OK" : "ERROR"}
                </span>
                <span className="text-zinc-400">{consoleResult.latencyMs} ms</span>
              </div>
              <CopyChip
                value={JSON.stringify(consoleResult.payload, null, 2)}
                label="Copy JSON"
                copiedLabel="Copied"
                iconSize="h-3 w-3"
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
              />
            </div>
            <pre className="max-h-64 overflow-auto p-4 font-mono text-xs text-zinc-200">
              {JSON.stringify(consoleResult.payload, null, 2)}
            </pre>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#07080a]">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-3 py-2">
            <div className="flex items-center gap-1">
              {LANGS.map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setSnippetLang(lang)}
                  className={`rounded-full px-2.5 py-1 font-mono text-[11px] transition ${
                    snippetLang === lang ? "bg-[#2EE59D]/15 text-[#6EE7B7]" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
            <CopyChip
              value={syncedSnippet}
              label="Copy"
              copiedLabel="Copied"
              iconSize="h-3 w-3"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:text-white"
            />
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-zinc-300">
            {syncedSnippet}
          </pre>
        </div>
      </section>

      <section id="overview" className="arc-card scroll-mt-36 rounded-3xl p-6">
        <h2 className="text-lg font-semibold text-white">Overview &amp; Base URL</h2>
        <p className="mt-1.5 text-sm text-zinc-400">
          Zero-authentication REST endpoints. No API keys required.
        </p>
        <div className="mt-3 flex items-center justify-between rounded-2xl border border-white/[0.08] bg-[#07080a] px-4 py-3 font-mono text-xs text-[#6EE7B7]">
          <span>{origin}/api/v1</span>
          <CopyChip
            value={`${origin}/api/v1`}
            label="Copy"
            copiedLabel="Copied"
            iconSize="h-3.5 w-3.5"
            className="inline-flex items-center gap-1 text-zinc-400 hover:text-white"
          />
        </div>
      </section>

      <section id="email-api" className="arc-card scroll-mt-36 space-y-3 rounded-3xl p-6">
        <h2 className="text-lg font-semibold text-white">Email API</h2>
        {[
          { method: "GET", path: "/api/v1/email/options", desc: "Lists supported generation rules and custom_domains." },
          {
            method: "POST",
            path: "/api/v1/email/generate",
            desc: "Provisions a random or custom 24h address. Supports { username?, domain?, custom_domain?, options? }.",
          },
          {
            method: "GET",
            path: "/api/v1/email/{email}/messages",
            desc: "Polls incoming messages, expiry timestamps, and auto-extracted otp_code values.",
          },
          {
            method: "GET",
            path: "/api/v1/email/{email}/messages/{message_id}",
            desc: "Returns sanitized HTML and plain-text email content.",
          },
          {
            method: "DELETE",
            path: "/api/v1/email/{email}",
            desc: "Burns a disposable mailbox and deletes all stored messages immediately.",
          },
          {
            method: "POST",
            path: "/api/v1/email/inbound",
            desc: "Receives raw MIME or JSON emails forwarded from Cloudflare Email Workers (secured via X-ArcMail-Secret).",
          },
        ].map((ep) => (
          <div key={ep.path} className="rounded-2xl border border-white/[0.07] bg-[#07080a] p-4">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span
                className={`rounded px-2 py-0.5 font-semibold ${
                  ep.method === "GET"
                    ? "bg-[#2EE59D]/15 text-[#6EE7B7]"
                    : ep.method === "DELETE"
                    ? "bg-rose-500/15 text-rose-300"
                    : "bg-sky-500/15 text-sky-300"
                }`}
              >
                {ep.method}
              </span>
              <span className="text-white">{ep.path}</span>
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">{ep.desc}</p>
          </div>
        ))}
      </section>

      <section id="sms-api" className="arc-card scroll-mt-36 space-y-3 rounded-3xl p-6">
        <h2 className="text-lg font-semibold text-white">SMS API</h2>
        {[
          { method: "GET", path: "/api/v1/sms/countries", desc: "Lists active live cellular gateways (GB, FI, NL)." },
          {
            method: "POST",
            path: "/api/v1/sms/generate",
            desc: "Allocates a live public E.164 phone number for an optional country code.",
          },
          {
            method: "GET",
            path: "/api/v1/sms/{number}/messages",
            desc: "Polls incoming SMS messages and extracted OTP codes.",
          },
        ].map((ep) => (
          <div key={ep.path} className="rounded-2xl border border-white/[0.07] bg-[#07080a] p-4">
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span
                className={`rounded px-2 py-0.5 font-semibold ${
                  ep.method === "GET"
                    ? "bg-[#2EE59D]/15 text-[#6EE7B7]"
                    : "bg-sky-500/15 text-sky-300"
                }`}
              >
                {ep.method}
              </span>
              <span className="text-white">{ep.path}</span>
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">{ep.desc}</p>
          </div>
        ))}
      </section>

      <section id="errors" className="arc-card scroll-mt-36 space-y-3 rounded-3xl p-6">
        <h2 className="text-lg font-semibold text-white">Standardized Errors</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { code: "INVALID_EMAIL", status: 400, note: "Malformed email address." },
            { code: "INVALID_HANDLE", status: 400, note: "Invalid or reserved custom username." },
            { code: "EMAIL_TAKEN", status: 409, note: "Custom 24h inbox is already active." },
            { code: "INVALID_COUNTRY", status: 400, note: "Unsupported country code." },
            { code: "MESSAGE_NOT_FOUND", status: 404, note: "Message ID not found." },
            { code: "RATE_LIMIT_EXCEEDED", status: 429, note: "60 requests / 60s exceeded." },
          ].map((err) => (
            <div key={err.code} className="rounded-2xl border border-white/[0.07] bg-[#07080a] p-4">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="font-semibold text-amber-400">{err.code}</span>
                <span className="rounded bg-white/[0.06] px-2 py-0.5 text-zinc-300">{err.status}</span>
              </div>
              <p className="mt-1.5 text-xs text-zinc-400">{err.note}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="recipes" className="arc-card scroll-mt-36 space-y-3 rounded-3xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white">Automation Recipes</h2>
          <div className="flex gap-1 rounded-full border border-white/[0.1] bg-[#07080a] p-1">
            {LANGS.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setRecipeLang(lang)}
                className={`rounded-full px-2.5 py-1 font-mono text-[11px] ${
                  recipeLang === lang ? "bg-[#2EE59D]/15 text-[#6EE7B7]" : "text-zinc-400"
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>
        <pre className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-[#07080a] p-4 font-mono text-xs leading-relaxed text-zinc-300">
          {buildRecipe(recipeLang, origin)}
        </pre>
      </section>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <section id="rate-limits" className="arc-card scroll-mt-36 rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-white">Rate Limits</h2>
          <p className="mt-2 text-xs leading-relaxed text-zinc-400">
            <strong className="text-white">60 requests / 60 seconds</strong> per IP. Exceeding the limit returns HTTP <code className="font-mono text-amber-400">429</code>.
          </p>
        </section>

        <section id="deployment" className="arc-card scroll-mt-36 rounded-3xl p-6">
          <h2 className="text-lg font-semibold text-white">Deployment</h2>
          <pre className="mt-3 rounded-2xl border border-white/[0.08] bg-[#07080a] px-3 py-2.5 font-mono text-xs text-zinc-200">
            docker compose up -d --build
          </pre>
        </section>
      </div>
    </div>
  );
}
