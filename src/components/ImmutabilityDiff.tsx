"use client";

import { Doc, Dash } from "./doc/Document";
import { IconWarn } from "./doc/icons";

const PERMANENT = [
  "Recipients",
  "Split shares",
  "Amount per period",
  "Cadence",
  "Total cap",
  "Expiry",
];

export function ImmutabilityDiff() {
  return (
    <Doc title="TERMS OF PERMANENCE" subtitle="WHAT SIGNING FIXES FOREVER">
      <div className="grid sm:grid-cols-2 gap-8">
        <div>
          <div className="caption mb-4">Becomes permanent</div>
          <ul className="space-y-[10px]">
            {PERMANENT.map((item) => (
              <li
                key={item}
                className="flex items-baseline gap-3 text-[13px] text-[var(--ink)]"
              >
                <span className="text-[var(--accent)]">▪</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <div className="caption mb-4">Can still change</div>
          <p className="font-display text-[26px] text-[var(--ink)]">Nothing.</p>
          <Dash className="my-5" />
          <p className="text-[13px] leading-relaxed text-[var(--ink-soft)]">
            You may cancel the rule. That is the whole of your remaining
            authority over it — and cancelling stops future payments only.
          </p>
        </div>
      </div>

      <Dash className="my-6" />

      <div className="permanent">
        <IconWarn />
        <span>
          No later instruction — yours or anyone’s — can widen a committed rule.
        </span>
      </div>
    </Doc>
  );
}
