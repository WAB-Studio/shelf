"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@radix-ui/themes";

// Copies `text`; the label turns to `copiedLabel` for a moment, or to `failedLabel` where the browser refuses.
export function CopyButton({ text, label, copiedLabel, failedLabel }: { text: string; label: string; copiedLabel: string; failedLabel: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }

  return (
    <Button type="button" variant="soft" onClick={copy}>
      {state === "copied" ? copiedLabel : state === "failed" ? failedLabel : label}
    </Button>
  );
}
