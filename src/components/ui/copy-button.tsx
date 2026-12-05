"use client";

import { useState } from "react";

export function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copiá el texto:", text);
    }
  }
  return (
    <button type="button" className="btn btn-secondary btn-sm" onClick={copy} aria-live="polite">
      {copied ? "¡Copiado!" : label}
    </button>
  );
}
