"use client";

import React, { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import styles from "../MediaPlayer.module.css";
import {
  EDGE_MASCOT,
  EDGE_TOUR_STEPS,
  nextTourStep,
  prevTourStep,
  safeLocalStorage,
  setTourDismissed,
} from "../../lib/edgeMascotManifest";

const ACTION_LABELS = /(SEE IT|HEAR IT|READ IT|CONTACT US)/;

interface EdgeTourProps {
  /** Whether "Don't show again" starts ticked (the visitor already opted out). */
  initialDontShow: boolean;
  /** The tour was finished, skipped or closed. */
  onClose: () => void;
  /** CONTACT US on the last step, after the tour closes. */
  onContact?: () => void;
}

/** The "Getting Started" walkthrough: four steps, each with Edge alongside. */
export default function EdgeTour({ initialDontShow, onClose, onContact }: EdgeTourProps) {
  const [step, setStep] = useState(0);
  const [dontShow, setDontShow] = useState(initialDontShow);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const current = EDGE_TOUR_STEPS[step];
  const mascotSrc = EDGE_MASCOT[current.pose];
  const isFirst = step === 0;
  const isLast = step === EDGE_TOUR_STEPS.length - 1;

  const close = () => {
    setTourDismissed(safeLocalStorage(), dontShow);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") setStep(nextTourStep);
    else if (e.key === "ArrowLeft") setStep(prevTourStep);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
  };

  return (
    <div
      className={styles.edgeTour}
      role="region"
      aria-label="Getting Started Tour"
      onKeyDown={handleKeyDown}
      id="edge-tour"
    >
      <button
        type="button"
        className={styles.welcomeDismissBtn}
        onClick={close}
        aria-label="Close tour"
        title="Close tour"
      >
        <X size={18} />
      </button>

      <div className={styles.edgeTourBody}>
        {failedSrc !== mascotSrc && (
          // External S3 image; next/image would need remotePatterns. Decorative, so alt="".
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={mascotSrc}
            src={mascotSrc}
            alt=""
            className={styles.edgeMascot}
            onError={() => setFailedSrc(mascotSrc)}
          />
        )}

        <div className={styles.edgeTourText} aria-live="polite">
          <span className={styles.edgeTourStepLabel}>
            Step {step + 1} of {EDGE_TOUR_STEPS.length}
          </span>
          <h4 className={styles.welcomeIntro}>{current.title}</h4>
          <p className={styles.welcomeParagraph}>
            {current.body
              .split(ACTION_LABELS)
              .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
          </p>
        </div>
      </div>

      <div className={styles.edgeTourDots} aria-label="Tour steps">
        {EDGE_TOUR_STEPS.map((s, i) => (
          <button
            key={s.pose}
            type="button"
            className={`${styles.edgeTourDot} ${i === step ? styles.edgeTourDotActive : ""}`}
            onClick={() => setStep(i)}
            aria-label={`Go to step ${i + 1}: ${s.title}`}
            aria-current={i === step ? "step" : undefined}
          />
        ))}
      </div>

      <div className={styles.edgeTourFooter}>
        <label className={styles.edgeTourCheckbox}>
          <input
            type="checkbox"
            checked={dontShow}
            onChange={(e) => setDontShow(e.target.checked)}
          />
          Don&apos;t show again
        </label>

        <div className={styles.edgeTourNav}>
          {!isLast && (
            <button type="button" className={styles.edgeTourBtnGhost} onClick={close}>
              Skip Tour
            </button>
          )}
          <button
            type="button"
            className={styles.edgeTourBtnGhost}
            onClick={() => setStep(prevTourStep)}
            aria-disabled={isFirst || undefined}
          >
            Back
          </button>
          {isLast && (
            <Link
              href="/#contact"
              className={styles.edgeTourBtnGhost}
              onClick={() => {
                close();
                onContact?.();
              }}
            >
              CONTACT US
            </Link>
          )}
          <button
            type="button"
            className={styles.edgeTourBtnPrimary}
            onClick={isLast ? close : () => setStep(nextTourStep)}
          >
            {isLast ? "Finish Tour" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
