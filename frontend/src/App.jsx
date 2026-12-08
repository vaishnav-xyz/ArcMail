import React, { useEffect, useState } from "react";
import OrbitalBackdrop from "./components/OrbitalBackdrop";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import TempMailPage from "./pages/TempMailPage";
import TempSmsPage from "./pages/TempSmsPage";
import ApiDocsPage from "./pages/ApiDocsPage";

const ROUTE_SEO = {
  "/": {
    title: "ArcMail — Free Disposable Email & Live Temporary SMS",
    description:
      "Spin up a throwaway email address in one click, catch real-time verification OTPs, use live virtual SMS numbers, and automate with a zero-key REST API.",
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

function normalizeRoute(pathname) {
  if (pathname === "/sms" || pathname.startsWith("/sms/")) return "/sms";
  if (pathname === "/api-docs" || pathname.startsWith("/api-docs/")) return "/api-docs";
  return "/";
}

export default function App() {
  const [route, setRoute] = useState(() => normalizeRoute(window.location.pathname));

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const meta = ROUTE_SEO[route] || ROUTE_SEO["/"];
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute("content", meta.description);
    const canonEl = document.querySelector('link[rel="canonical"]');
    if (canonEl) canonEl.setAttribute("href", meta.canonical);
    const ogUrlEl = document.querySelector('meta[property="og:url"]');
    if (ogUrlEl) ogUrlEl.setAttribute("content", meta.canonical);
    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute("content", meta.title);
  }, [route]);

  const navigate = (target) => {
    const next = normalizeRoute(target);
    if (next !== route) {
      window.history.pushState({}, "", next);
      setRoute(next);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-transparent text-white">
      <OrbitalBackdrop />
      <Navbar currentPath={route} onNavigate={navigate} />

      <main className="relative z-10 mx-auto w-full max-w-4xl flex-1 px-4 pb-12 pt-24 sm:px-6 sm:pt-28">
        {route === "/" && <TempMailPage />}
        {route === "/sms" && <TempSmsPage />}
        {route === "/api-docs" && <ApiDocsPage />}
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}
