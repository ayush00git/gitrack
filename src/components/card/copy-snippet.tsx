"use client";

import { CheckIcon, CopyIcon } from "@primer/octicons-react";
import { Button } from "@primer/react";
import { useEffect, useRef, useState } from "react";

/** The code for the README, with a copy button that says when it worked. */
export function CopySnippet({ text }: { text: string }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const code = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 4_000);
    return () => clearTimeout(timer);
  }, [result]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      // The browser can refuse. With the text selected, the keyboard still does it.
      code.current?.select();
      setResult("failed");
    }
  }

  return (
    <div>
      <textarea
        ref={code}
        readOnly
        aria-label="Code for your README"
        value={text}
        rows={4}
        onFocus={(event) => event.target.select()}
        className="block w-full resize-none rounded-lg border border-line bg-block p-3 font-mono text-xs text-fg"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="primary" size="large" leadingVisual={result === "copied" ? CheckIcon : CopyIcon} onClick={copy}>
          {result === "copied" ? "Copied" : "Copy for my README"}
        </Button>
        <span role="status" className="text-sm text-fg-muted">
          {result === "failed" && "Your browser didn't allow it. The code is selected, so copy it with the keyboard."}
        </span>
      </div>
    </div>
  );
}
