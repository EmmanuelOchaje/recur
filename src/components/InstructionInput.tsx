"use client";

import { useEffect, useRef, useState } from "react";
import type { Contact } from "./ContactsManager";
import { Frame, Doc, Caption, Dash } from "./doc/Document";
import { IconPen, IconPerson, IconWarn } from "./doc/icons";
import type { ParseResult } from "@/lib/parse-result";

interface InstructionInputProps {
  onParsed: (result: ParseResult, instruction: string) => void;
  contacts: Contact[];
  onManageContacts: () => void;
  /** Restores the text after a refusal or an error, so nothing is retyped. */
  initialInstruction?: string;
}

const EXAMPLES = [
  "Send 1000 USDC to 0x8F2C… every month for one year.",
  "Split 500 USDC weekly 60/40 between Ada and Bello, cap 5000.",
  "Pay 100 USDC daily until March 31, 2027.",
];

/**
 * Submits an instruction and hands back a three-way result. Any failure of
 * ours — network, unreadable body, missing status — becomes `error` here.
 * Only the server may declare a refusal.
 */
export async function parseInstruction(
  instruction: string,
  contacts: Contact[]
): Promise<ParseResult> {
  let response: Response;

  try {
    response = await fetch("/api/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instruction, contacts }),
    });
  } catch (err) {
    return {
      status: "error",
      message:
        err instanceof Error
          ? `The request never reached the server: ${err.message}`
          : "The request never reached the server.",
    };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return {
      status: "error",
      message: `The server replied with ${response.status} and a body that was not JSON.`,
    };
  }

  const result = body as Partial<ParseResult>;

  if (
    result?.status === "rule" ||
    result?.status === "refused" ||
    result?.status === "error"
  ) {
    return result as ParseResult;
  }

  // An unrecognised shape is our problem, never the user's instruction.
  return {
    status: "error",
    message: `The server replied with ${response.status} in an unrecognised shape.`,
  };
}

export function InstructionInput({
  onParsed,
  contacts,
  onManageContacts,
  initialInstruction = "",
}: InstructionInputProps) {
  const [instruction, setInstruction] = useState(initialInstruction);
  const [parsing, setParsing] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [reader, setReader] = useState<"model" | "offline" | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Which reader is behind /api/parse. Shown plainly when it isn't the model.
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((d) => setReader(d.reader === "offline" ? "offline" : "model"))
      .catch(() => setReader(null));
  }, []);

  // Coming back from a refusal or an error, the text is already here — put
  // the cursor at the end of it rather than making them find their place.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    const end = el.value.length;
    el.setSelectionRange(end, end);
  }, []);

  const handleParse = async () => {
    if (!instruction.trim()) {
      setEmpty(true);
      textareaRef.current?.focus();
      return;
    }

    setParsing(true);
    setEmpty(false);

    const result = await parseInstruction(instruction, contacts);

    setParsing(false);
    onParsed(result, instruction);
  };

  return (
    <Frame words={["Recur", "RULE", "Draft"]}>
      {/* One screen, no scrolling: the instruction on the left, everything
          that used to sit below it stacked alongside on the right. */}
      <div className="max-w-6xl mx-auto">
        <header className="flex flex-wrap items-baseline gap-x-6 gap-y-2 mb-6">
          <h1 className="font-display text-[44px] leading-none tracking-tight text-[var(--accent)]">
            Recur
          </h1>
          <p className="caption">
            Say the rule once · Sign once · The contract does the rest
          </p>
        </header>

        {reader === "offline" && (
          <div className="permanent mb-5">
            <IconWarn />
            <span>
              No API key is set, so instructions are being read by the offline
              fallback. It understands only plainly-worded rules and refuses
              the rest.
            </span>
          </div>
        )}

        <div className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(260px,1fr)] gap-8 items-start">
          {/* ---------------- Left: write the instruction ---------------- */}
          <Doc title="INSTRUCTION" subtitle="WRITTEN IN YOUR OWN WORDS">
            <label className="block">
              <span className="label">The payment rule</span>
              <textarea
                ref={textareaRef}
                value={instruction}
                onChange={(e) => {
                  setInstruction(e.target.value);
                  if (empty) setEmpty(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handleParse();
                }}
                placeholder="Split 500 USDC monthly between Ada 50%, Bello 30%, Chidi 20% — stop after 3000 total or 31 December."
                className="input h-32 resize-none leading-relaxed"
              />
            </label>

            {empty && (
              <p className="caption mt-3 text-[var(--warn)]">
                Write the instruction first — nothing is assumed for you
              </p>
            )}

            <Dash className="my-5" />

            <button onClick={handleParse} disabled={parsing} className="btn">
              {parsing ? "Reading the instruction…" : "Read & Draft the Rule"}
            </button>

            <p className="caption mt-3 text-center">
              Ctrl + Enter · Nothing is committed at this step
            </p>
          </Doc>

          {/* ---------------- Right: reference, alongside ---------------- */}
          <aside className="space-y-6 stagger">
            <section className="space-y-3">
              <div className="field-label">
                <IconPen />
                Specimen instructions
              </div>
              <ul className="space-y-2">
                {EXAMPLES.map((ex) => (
                  <li key={ex}>
                    <button
                      onClick={() => setInstruction(ex)}
                      className="text-left text-[12px] leading-relaxed text-[var(--ink-soft)] hover:text-[var(--accent)] transition-colors"
                    >
                      — {ex}
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <Dash />

            <section className="space-y-3">
              <div className="field-label">
                <IconPerson />
                Contact book
              </div>
              <p className="text-[12px] leading-relaxed text-[var(--ink-soft)]">
                {contacts.length > 0 ? (
                  <>
                    {contacts.length} name
                    {contacts.length !== 1 ? "s" : ""} on file. An unknown name
                    is refused, never guessed.
                  </>
                ) : (
                  <>
                    No names on file. Add contacts to write “Ada” instead of a
                    forty-character address.
                  </>
                )}
              </p>
              <button
                onClick={onManageContacts}
                className="btn btn-quiet btn-inline"
              >
                {contacts.length > 0 ? "Manage" : "Add contacts"}
              </button>
            </section>

            <Dash />

            <Caption>
              A rule, once committed, cannot be widened by any later instruction
            </Caption>
          </aside>
        </div>
      </div>
    </Frame>
  );
}
