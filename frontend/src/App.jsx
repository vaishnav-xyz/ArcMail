import React, { useEffect, useState } from "react";
import OrbitalBackdrop from "./components/OrbitalBackdrop";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import TempMailPage from "./pages/TempMailPage";
import TempSmsPage from "./pages/TempSmsPage";
import ApiDocsPage from "./pages/ApiDocsPage";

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
