"use client";

import { useState } from "react";

interface Span {
  field: string;
  start: number;
  end: number;
}

interface SpanHighlightProps {
  instruction: string;
  spans: Span[];
  hoveredField?: string;
}

export function SpanHighlight({
  instruction,
  spans,
  hoveredField,
}: SpanHighlightProps) {
  const parts: Array<{
    text: string;
    field?: string;
    isHighlighted: boolean;
  }> = [];

  let lastEnd = 0;
  const sortedSpans = [...spans].sort((a, b) => a.start - b.start);

  for (const span of sortedSpans) {
    if (span.start > lastEnd) {
      parts.push({
        text: instruction.slice(lastEnd, span.start),
        isHighlighted: false,
      });
    }

    parts.push({
      text: instruction.slice(span.start, span.end),
      field: span.field,
      isHighlighted: span.field === hoveredField,
    });

    lastEnd = span.end;
  }

  if (lastEnd < instruction.length) {
    parts.push({
      text: instruction.slice(lastEnd),
      isHighlighted: false,
    });
  }

  return (
    <div className="text-[13px] leading-[2] text-[var(--ink-soft)]">
      {parts.map((part, i) => (
        <span
          key={i}
          className={`transition-colors ${
            part.field && part.isHighlighted
              ? "bg-[rgba(138,75,42,0.14)] text-[var(--ink)] border-b border-[var(--warn)]"
              : part.field && hoveredField
                ? "opacity-40"
                : part.field
                  ? "text-[var(--ink)]"
                  : ""
          }`}
        >
          {part.text}
        </span>
      ))}
    </div>
  );
}
