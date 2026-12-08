import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

export default function CopyChip({
  value,
  label = "Copy",
  copiedLabel = "Copied!",
  className = "",
  iconSize = "h-4 w-4",
  disabled = false,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e) => {
    e?.stopPropagation?.();
    if (!value || disabled) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={disabled || !value}
      className={className}
    >
      {copied ? (
        <>
          <Check className={`${iconSize} text-emerald-400`} />
          <span>{copiedLabel}</span>
        </>
      ) : (
        <>
          <Copy className={iconSize} />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
