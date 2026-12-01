"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";

export function CopyReleaseLink() {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setMessage("Link copied. Recipients need access to this project.");
    } catch {
      setMessage("Copy the URL from your browser. Recipients need access to this project.");
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <Button type="button" size="sm" variant="secondary" onClick={copy}><Copy size={14} aria-hidden="true" /> Copy link</Button>
      <p className="text-[12px] text-text-muted" role="status">{message}</p>
    </div>
  );
}
