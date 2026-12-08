"use client";

import { Copy } from "lucide-react";
import { useState } from "react";

export function CopyButton({ label, value }: { label: string; value: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Copied");
    } catch {
      setMessage("Select and copy the text manually.");
    }
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2 print:hidden">
      <button type="button" onClick={copy} aria-label={label} title={label} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-green-800 hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800">
        <Copy size={14} aria-hidden="true" />{label === "Copy address" ? label : "Copy"}
      </button>
      <span role="status" className="text-xs text-gray-600">{message}</span>
    </span>
  );
}
