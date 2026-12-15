"use client";

import React, { useEffect, useRef, useState } from "react";
import { Share2, Check } from "lucide-react";
import styles from "./ShareButton.module.css";
import { resolveShareUrl } from "@/lib/share";

export interface ShareButtonProps {
  /** Page to share. A site path such as "/rule-of-three" is turned into a full link. */
  url: string;
  /** Title passed to the device share sheet. */
  title: string;
  /** Optional sentence passed to the device share sheet. */
  text?: string;
  /** Button label. */
  label?: string;
  /** Extra class for the button, so it can match the toolbar it sits in. */
  className?: string;
  id?: string;
}

type ShareState = "idle" | "copied" | "manual";

/**
 * One reusable Share button for any page or piece of content.
 * Uses the device share sheet where there is one, otherwise copies the link.
 * If copying isn't allowed, it shows the link so the guest can copy it by hand.
 */
export default function ShareButton({
  url,
  title,
  text,
  label = "Share",
  className,
  id,
}: ShareButtonProps) {
  const [state, setState] = useState<ShareState>("idle");
  const [fullUrl, setFullUrl] = useState(url);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
    };
  }, []);

  const handleShare = async () => {
    const link = resolveShareUrl(url, window.location.origin);
    setFullUrl(link);

    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: link });
        return;
      } catch (err) {
        // The guest closed the share sheet: nothing more to do.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
    } catch {
      setState("manual");
      return;
    }

    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(() => setState("idle"), 2500);
  };

  return (
    <span className={styles.wrapper}>
      <button
        type="button"
        id={id}
        className={className ?? styles.button}
        onClick={handleShare}
        aria-label={`${label}: ${title}`}
      >
        {state === "copied" ? <Check size={14} /> : <Share2 size={14} />}
        <span>{state === "copied" ? "Link copied" : label}</span>
      </button>
      {state === "manual" && (
        <input
          className={styles.manualLink}
          type="text"
          readOnly
          value={fullUrl}
          aria-label="Link to copy"
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
        />
      )}
      <span className={styles.srOnly} role="status" aria-live="polite">
        {state === "copied" ? "Link copied" : ""}
      </span>
    </span>
  );
}
