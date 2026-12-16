import React, { useCallback, useEffect, useState } from "react";
import OrbitalBackdrop from "./components/OrbitalBackdrop";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import TempMailPage from "./pages/TempMailPage";
import TempSmsPage from "./pages/TempSmsPage";
import ApiDocsPage from "./pages/ApiDocsPage";

const ROUTE_SEO = {
  "/": {
    title: "ArcMail — Free 24h Disposable Email & Live Temporary SMS",
    description:
      "Create a custom 24-hour disposable email on your own domain or generate an unguessable address in one click—catch verification OTPs, live SMS, and automate via REST API.",
    canonical: "https://arcmail.vaishnav.fun/",
  },
  "/inbox": {
    title: "Live 24h Inbox — ArcMail",
    description:
      "Read incoming emails and extracted verification OTPs in real time. Custom 24-hour disposable mailboxes auto-delete after expiry.",
    canonical: "https://arcmail.vaishnav.fun/",
  },
  "/sms": {
    title: "Virtual SMS Numbers & Live OTP Routing — ArcMail",
    description:
      "Grab an active public SMS line across the UK, Finland, or Netherlands to catch verification texts and OTP codes in real time.",
    canonical: "https://arcmail.vaishnav.fun/sms",
  },
  "/api-docs": {
    title: "API Reference & Live Playground — ArcMail",
    description:
      "Programmatically spin up throwaway email inboxes, allocate live SMS lines, and parse incoming OTP codes with ArcMail's zero-key REST API.",
    canonical: "https://arcmail.vaishnav.fun/api-docs",
  },
};

function parseLocation(loc = window.location) {
  const pathname = loc.pathname || "/";
  const search = loc.search || "";
  if (pathname === "/sms" || pathname.startsWith("/sms/")) {
    return { route: "/sms", inboxEmail: "", openModal: false };
  }
  if (pathname === "/api-docs" || pathname.startsWith("/api-docs/")) {
    return { route: "/api-docs", inboxEmail: "", openModal: false };
  }
  if (pathname.startsWith("/inbox/")) {
    const raw = pathname.slice("/inbox/".length).replace(/\/+$/, "");
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
    }
    if (decoded && decoded.includes("@")) {
      return { route: "/inbox", inboxEmail: decoded, openModal: false };
    }
  }
  const params = new URLSearchParams(search);
  return { route: "/", inboxEmail: "", openModal: params.get("open") === "inbox" };
}

export default function App() {
  const [locState, setLocState] = useState(() => parseLocation(window.location));

  useEffect(() => {
    const onPopState = () => {
      setLocState(parseLocation(window.location));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const meta = ROUTE_SEO[locState.route] || ROUTE_SEO["/"];
    const title =
      locState.route === "/inbox" && locState.inboxEmail
        ? `${locState.inboxEmail} — Live 24h Inbox | ArcMail`
        : meta.title;
    document.title = title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute("content", meta.description);
    const robotsEl = document.querySelector('meta[name="robots"]');
    if (robotsEl) {
      robotsEl.setAttribute(
        "content",
        locState.route === "/inbox" ? "noindex, nofollow" : "index, follow"
      );
    }
    const canonEl = document.querySelector('link[rel="canonical"]');
    if (canonEl) canonEl.setAttribute("href", meta.canonical);
    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute("content", meta.canonical);
    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute("content", title);
    const ogDescEl = document.querySelector('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.setAttribute("content", meta.description);
    const twTitleEl = document.querySelector('meta[name="twitter:title"]');
    if (twTitleEl) twTitleEl.setAttribute("content", title);
    const twDescEl = document.querySelector('meta[name="twitter:description"]');
    if (twDescEl) twDescEl.setAttribute("content", meta.description);
  }, [locState.route, locState.inboxEmail]);

  const navigate = useCallback((target) => {
    const nextUrl = target.startsWith("/") ? target : `/${target}`;
    window.history.pushState({}, "", nextUrl);
    setLocState(parseLocation(window.location));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const navHighlight = locState.route === "/inbox" ? "/" : locState.route;

  return (
    <div className="relative flex min-h-screen flex-col bg-transparent text-white">
      <OrbitalBackdrop />
      <Navbar currentPath={navHighlight} onNavigate={navigate} />

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 pb-14 pt-24 sm:px-6 sm:pt-28">
        {(locState.route === "/" || locState.route === "/inbox") && (
          <TempMailPage
            inboxEmail={locState.inboxEmail}
            initialModalOpen={locState.openModal}
            onNavigate={navigate}
          />
        )}
        {locState.route === "/sms" && <TempSmsPage />}
        {locState.route === "/api-docs" && <ApiDocsPage />}
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}
