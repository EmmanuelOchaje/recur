"use client";

import { ReactNode } from "react";
import { StubMark } from "./icons";

/* ------------------------------------------------------------------
   The document primitives. Every screen in Recur is built from these:
   a framed sheet with the wordmark behind it, and cards that carry a
   stub, ruled fields, and a serial number.
   ------------------------------------------------------------------ */

/** The green frame, cream sheet, registration guides and wordmark. */
export function Frame({
  words,
  children,
}: {
  /** Three lines of display type set behind the content. */
  words: [string, string, string];
  children: ReactNode;
}) {
  return (
    <div className="frame">
      <div className="sheet">
        <div className="guide-v" />
        <div className="guide-h" />

        <div className="wordmark" aria-hidden>
          <div className="wordmark-a">{words[0]}</div>
          <div className="wordmark-b">{words[1]}</div>
          <div className="wordmark-c">{words[2]}</div>
        </div>

        <div className="relative px-4 sm:px-10 py-10 screen-enter">{children}</div>
      </div>
    </div>
  );
}

/** A document card. `serial` prints in the stub as a running number. */
export function Doc({
  title,
  subtitle,
  serial,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  serial?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`doc doc-shadow doc-enter ${className}`}>
      <div className="stub">
        <div>
          <div className="stub-title">{title}</div>
          {subtitle && <div className="stub-sub">{subtitle}</div>}
        </div>
        <div className="flex items-start gap-4">
          {serial && (
            <div className="text-right leading-tight">
              <div className="stub-sub !mt-0">NO.</div>
              <div className="font-bold tracking-[0.14em] text-[22px] text-[var(--paper)]">
                {serial}
              </div>
            </div>
          )}
          <StubMark className="mt-1 opacity-85" />
        </div>
        <div className="notch" />
      </div>

      <div className="doc-body">{children}</div>
    </div>
  );
}

/** Label + value + optional sub-line, with a register icon. */
export function Field({
  icon,
  label,
  value,
  sub,
  small,
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  small?: boolean;
}) {
  return (
    <div>
      <div className="field-label">
        {icon}
        {label}
      </div>
      <div className={`field-value ${small ? "field-value-sm" : ""}`}>
        {value}
      </div>
      {sub && <div className="field-sub">{sub}</div>}
    </div>
  );
}

/** The dashed perforation rule used between field blocks. */
export function Dash({ className = "" }: { className?: string }) {
  return <div className={`dash ${className}`} />;
}

/** Section heading in the caption style used throughout. */
export function Caption({ children }: { children: ReactNode }) {
  return <div className="caption">{children}</div>;
}

/**
 * A barcode drawn deterministically from a seed, so the same rule always
 * prints the same bars. Purely visual — it encodes nothing.
 */
export function Barcode({
  seed,
  height = 52,
  bars = 44,
}: {
  seed: string;
  height?: number;
  bars?: number;
}) {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;

  const widths: Array<{ w: number; on: boolean }> = [];
  for (let i = 0; i < bars; i++) {
    const r = rand();
    widths.push({ w: r > 0.68 ? 5 : r > 0.4 ? 3 : 2, on: rand() > 0.12 });
  }

  return (
    <div
      className="flex items-end gap-[2px] barcode-print"
      style={{ height }}
      aria-hidden
    >
      {widths.map((b, i) => (
        <span
          key={i}
          className="block h-full bg-[var(--accent)]"
          style={{
            width: b.w,
            opacity: b.on ? 1 : 0,
            animationDelay: `${i * 8}ms`,
          }}
        />
      ))}
    </div>
  );
}

/** Right-aligned serial block that pairs with a barcode in a card footer. */
export function Serial({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="text-right leading-tight">
      <div className="caption">{label}</div>
      <div className="caption">NO.</div>
      <div className="font-bold text-[26px] tracking-[0.14em] text-[var(--accent)]">
        {value}
      </div>
    </div>
  );
}
