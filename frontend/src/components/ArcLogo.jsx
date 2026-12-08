import React from "react";

export default function ArcLogo({ className = "h-6 w-6" }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <rect
        width="40"
        height="40"
        rx="10"
        fill="#141414"
        stroke="#262626"
        strokeWidth="2"
      />
      <path
        d="M11 16l9 6 9-6"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="21" r="2.5" fill="#0099FF" />
    </svg>
  );
}
