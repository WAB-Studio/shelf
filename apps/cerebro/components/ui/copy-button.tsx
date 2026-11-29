"use client";

import { useState } from "react";
import { Button } from "@radix-ui/themes";

// Copies `text`; the label turns to `copiedLabel` for a moment, or to `failedLabel` where the browser refuses.
export function CopyButton({ text, label, copiedLabel, failedLabel }: { text: string; label: string; copiedLabel: string; failedLabel: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), 2000);
  }

  return (
    <Button type="button" variant="soft" onClick={copy}>
      {state === "copied" ? copiedLabel : state === "failed" ? failedLabel : label}
    </Button>
  );
}
