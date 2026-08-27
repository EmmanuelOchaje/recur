"use client";

// Line icons for document fields — 24×24, stroked, no fills.
// Deliberately spare: these are register marks, not decoration.

type IconProps = { className?: string };

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function IconAmount(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 115 0c0 2-5 1.5-5 4a2.5 2.5 0 105 0" />
    </svg>
  );
}

export function IconCadence(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <path d="M20 12a8 8 0 10-2.6 5.9" />
      <path d="M20 6v6h-6" />
    </svg>
  );
}

export function IconRecipient(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <path d="M4 7h16v12H4z" />
      <path d="M4 7l8 6 8-6" />
    </svg>
  );
}

export function IconDate(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </svg>
  );
}

export function IconCap(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <path d="M12 3l8 4v6c0 4.4-3.4 7.4-8 8-4.6-.6-8-3.6-8-8V7z" />
    </svg>
  );
}

export function IconWarn(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <path d="M12 3l9 16H3z" />
      <path d="M12 9v5M12 17h.01" />
    </svg>
  );
}

export function IconTx(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <path d="M10 14L21 3M21 3v6M21 3h-6" />
      <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
    </svg>
  );
}

export function IconPerson(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0116 0" />
    </svg>
  );
}

export function IconPen(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <path d="M4 20h4L20 8a2.8 2.8 0 10-4-4L4 16z" />
      <path d="M14 6l4 4" />
    </svg>
  );
}

export function IconLedger(p: IconProps) {
  return (
    <svg {...base} {...p}>
      <path d="M5 3h11l4 4v14H5z" />
      <path d="M9 9h7M9 13h7M9 17h4" />
    </svg>
  );
}

/** The perforated-ticket mark that sits in every stub. */
export function StubMark({ className }: IconProps) {
  return (
    <svg
      className={className}
      width="30"
      height="20"
      viewBox="0 0 30 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <path d="M2 4h26v3.2a2.8 2.8 0 000 5.6V16H2v-3.2a2.8 2.8 0 000-5.6z" />
      <path d="M11 6v8M19 6v8" strokeDasharray="2 2" />
    </svg>
  );
}
