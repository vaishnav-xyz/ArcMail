import React from "react";

export default function Footer({ onNavigate }) {
  const year = new Date().getFullYear();

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer
      className="relative z-10 mt-14 border-t border-[#F2EEE6]/20 bg-transparent"
      style={{ fontFamily: "'DM Mono', ui-monospace, SFMono-Regular, Menlo, monospace" }}
    >
      <div className="flex flex-col items-start justify-between gap-x-6 gap-y-2 px-4 py-4 min-[421px]:flex-row min-[421px]:flex-wrap min-[421px]:items-center sm:px-[clamp(1rem,3.2vw,3rem)]">
        <span className="text-[11px] font-normal lowercase tracking-[0.03em] text-[#F2EEE6]/60">
          © {year} arcmail
        </span>

        <div className="flex flex-wrap items-center gap-4 text-[11px] font-normal lowercase tracking-[0.03em] text-[#F2EEE6]/60">
          <span>throwaway inbox &amp; sms routing</span>
          <span className="text-[#F2EEE6]/25">•</span>
          <button
            type="button"
            onClick={() => onNavigate("/api-docs")}
            className="border-b border-transparent py-0.5 text-[#F2EEE6]/75 transition-colors duration-200 hover:border-[#0EA5E9] hover:text-[#0EA5E9]"
          >
            api playground
          </button>
          <span className="text-[#F2EEE6]/25">•</span>
          <a
            href="https://github.com/vaishnav-xyz/ArcMail"
            target="_blank"
            rel="noopener noreferrer"
            className="border-b border-transparent py-0.5 text-[#F2EEE6]/75 transition-colors duration-200 hover:border-[#0EA5E9] hover:text-[#0EA5E9]"
          >
            github
          </a>
        </div>

        <button
          type="button"
          onClick={scrollToTop}
          className="inline-flex min-h-[36px] items-center border-b border-transparent py-1 text-[11px] lowercase text-[#F2EEE6] transition-colors duration-200 hover:border-[#0EA5E9] hover:text-[#0EA5E9] sm:min-h-0"
        >
          top ↑
        </button>
      </div>

      <div
        className="overflow-hidden px-4 pb-5 pt-2 sm:px-[clamp(1rem,3.2vw,3rem)]"
        aria-hidden="true"
      >
        <div className="border-b border-[#F2EEE6]/20 pb-3 text-center">
          <p
            className="m-0 inline-block origin-center select-none whitespace-nowrap font-bold leading-[0.9] tracking-[0.06em] text-transparent"
            style={{
              fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
              fontSize: "clamp(2.1rem, 7vw, 5.8rem)",
              transform: "scaleX(1.16)",
              backgroundImage:
                "linear-gradient(180deg, rgba(242, 238, 230, 0.24) 0%, rgba(242, 238, 230, 0.04) 92%)",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
            }}
          >
            ArcMail
          </p>
        </div>
      </div>
    </footer>
  );
}
