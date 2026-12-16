import React from "react";
import { Mail, MessageSquare, Terminal } from "lucide-react";
import ArcLogo from "./ArcLogo";

const NAV_ITEMS = [
  { path: "/", label: "Temp Mail", icon: Mail },
  { path: "/sms", label: "Temp SMS", icon: MessageSquare },
  { path: "/api-docs", label: "API Docs", icon: Terminal },
];

export default function Navbar({ currentPath, onNavigate }) {
  return (
    <header className="fixed inset-x-0 top-5 z-50 flex justify-center px-4 sm:top-6">
      <div className="relative">
        <div
          className="pointer-events-none absolute -inset-1.5 rounded-full opacity-65 blur-xl"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(14, 165, 233, 0.35), rgba(46, 229, 157, 0.25), transparent 75%)",
          }}
        />

        <nav
          aria-label="Primary navigation"
          className="relative flex items-center gap-1.5 rounded-full border border-white/[0.16] bg-[#0E131D]/80 px-2.5 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.7)] backdrop-blur-2xl sm:gap-2 sm:px-3"
        >
          <div className="pointer-events-none absolute inset-x-8 top-0 h-[1px] bg-gradient-to-r from-sky-400/0 via-sky-400/60 to-emerald-400/0" />

          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="group flex items-center gap-2 rounded-full px-2.5 py-1.5 text-sm font-semibold tracking-tight text-white transition hover:text-sky-200"
          >
            <ArcLogo className="h-[22px] w-[22px] transition-transform duration-200 group-hover:scale-105" />
            <span>ArcMail</span>
          </button>

          <span className="h-1 w-1 rounded-full bg-sky-400/50" />

          <div className="flex items-center gap-1">
            {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
              const active = currentPath === path;
              return (
                <button
                  key={path}
                  type="button"
                  onClick={() => onNavigate(path)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-150 sm:px-3.5 sm:text-[13px] ${
                    active
                      ? "border border-sky-400/35 bg-gradient-to-r from-sky-500/20 to-emerald-400/15 text-white shadow-[0_0_16px_-4px_rgba(56,189,248,0.45),inset_0_1px_0_rgba(255,255,255,0.25)]"
                      : "border border-transparent text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? "text-[#2EE59D]" : "text-zinc-400"}`} />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigate("/?open=inbox")}
            className="ml-1 hidden items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#07090D] shadow-[0_0_18px_-4px_rgba(56,189,248,0.55)] transition hover:bg-zinc-100 sm:inline-flex"
          >
            Open inbox
          </button>
        </nav>
      </div>
    </header>
  );
}
