"use client";

import { ImageOff, Printer } from "lucide-react";
import { useState } from "react";

const buttonClass = "inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-green-800 hover:bg-green-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800 print:hidden";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className={buttonClass}><Printer size={16} aria-hidden="true" />Print summary</button>;
}

export function ReferenceImage({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  const safe = /^(https?:\/\/|\/(?!\/))/i.test(src) && !/[\\\s]/.test(src);
  return safe && !failed ? (
    <img src={src} alt="Current product reference" referrerPolicy="no-referrer" width={56} height={56}
      ref={image => {
        // A cached failure can finish before React attaches the error handler.
        if (image?.complete && image.naturalWidth === 0) setFailed(true);
      }}
      className="h-14 w-14 shrink-0 rounded-lg border object-cover" onError={() => setFailed(true)} />
  ) : (
    <span role="img" aria-label="Image unavailable" className="grid h-14 w-14 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-500">
      <ImageOff size={18} aria-hidden="true" />
    </span>
  );
}
