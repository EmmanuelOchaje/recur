import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { MissingKind, ParseResult } from "@/lib/parse-result";
import { localParse } from "@/lib/local-parse";

const SplitSchema = z.object({
  label: z.string(),
  recipient: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  bps: z.number().int().min(1).max(10000),
});

const RuleSchema = z.object({
  token: z.string(),
  amountPerPeriod: z.string().regex(/^\d+(\.\d+)?$/),
  periodSeconds: z.number().int().min(86400),
  totalCap: z.string().regex(/^\d+(\.\d+)?$/),
  expiresAt: z.string().datetime(),
  splits: z.array(SplitSchema).min(1).max(50),
  // A single immediate payment. Executed once, then discarded.
  oneOff: z.boolean().optional(),
});

const SpanSchema = z.object({
  field: z.enum(["amountPerPeriod", "periodSeconds", "totalCap", "expiresAt"]),
  start: z.number().int().min(0),
  end: z.number().int().min(0),
});

const MissingSchema = z.enum([
  "contact",
  "amount",
  "interval",
  "terminal",
  "token",
  "date",
  "splits",
]);

const ModelResponseSchema = z.union([
  z.object({
    ok: z.literal(true),
    rule: RuleSchema,
    restated: z.string(),
    spans: z.array(SpanSchema).optional(),
  }),
  z.object({
    ok: z.literal(false),
    reason: z.string(),
    missing: MissingSchema.optional(),
    subject: z.string().optional(),
  }),
]);

// TODO: Load from database or config
const CONTACTS = process.env.CONTACTS ? JSON.parse(process.env.CONTACTS) : [];
const SUPPORTED_TOKENS = ["USDC", "USDT", "DAI"];

/* ------------------------------------------------------------------ */
/* Response helpers — the only two shapes this route may return.      */
/* ------------------------------------------------------------------ */

function refused(
  reason: string,
  missing?: MissingKind,
  subject?: string
): NextResponse {
  const body: ParseResult = { status: "refused", reason, missing, subject };
  // A refusal is a successful read. It is not an HTTP failure.
  return NextResponse.json(body, { status: 200 });
}

function failed(message: string, httpStatus = 500): NextResponse {
  const body: ParseResult = { status: "error", message };
  return NextResponse.json(body, { status: httpStatus });
}

function buildSystemPrompt(
  contacts: any[],
  tokens: string[],
  currentTime: string
): string {
  const contactsList = contacts.length
    ? contacts.map((c: any) => `- ${c.label}: ${c.address}`).join("\n")
    : "(none saved yet)";

  return `You convert a person's plain-language payment instruction into a structured
rule that a smart contract will enforce.

You do not move money. You do not sign anything. You produce a draft that a
human reviews and approves. Once approved, the rule is written onchain and
becomes immutable.

## Your only two outputs

Return raw JSON. No prose, no markdown fences, no commentary.

SUCCESS:
{
  "ok": true,
  "rule": {
    "token": "USDC",
    "amountPerPeriod": "500",
    "periodSeconds": 2592000,
    "totalCap": "3000",
    "expiresAt": "2026-12-31T23:59:59Z",
    "splits": [
      { "label": "Ada", "recipient": "0x...", "bps": 5000 },
      { "label": "Bello", "recipient": "0x...", "bps": 3000 },
      { "label": "Chidi", "recipient": "0x...", "bps": 2000 }
    ]
  },
  "restated": "Every 30 days, pay 500 USDC split between Ada (250), Bello (150) and Chidi (100). Stops after 3000 USDC total.",
  "spans": [
    { "field": "amountPerPeriod", "start": 5, "end": 14 },
    { "field": "periodSeconds", "start": 15, "end": 22 },
    { "field": "totalCap", "start": 71, "end": 84 }
  ]
}

ONE-OFF (a single payment, sent now):
{
  "ok": true,
  "rule": {
    "token": "USDC",
    "amountPerPeriod": "20",
    "periodSeconds": 86400,
    "totalCap": "20",
    "expiresAt": "<CURRENT_TIME + 24h, ISO 8601>",
    "splits": [{ "label": "Ada", "recipient": "0x...", "bps": 10000 }],
    "oneOff": true
  },
  "restated": "Send 20 USDC to Ada now, once. Nothing repeats and nothing is filed."
}

REFUSAL:
{
  "ok": false,
  "reason": "I don't have an address for Sam",
  "missing": "contact",
  "subject": "Sam"
}

## Writing a refusal

"reason" is shown to the person as a headline. Write it in the first person,
about a decision you made. One clause. No trailing instruction, no apology,
no period at the end.
  Good: "I don't have an address for Sam"
  Good: "No amount was given"
  Good: "This rule has no way to stop"
  Bad:  "Failed to parse instruction"
  Bad:  "I don't have an address for Sam. Add them to your contacts first."

"missing" classifies what was absent. Use exactly one of:
  contact  — a recipient could not be resolved to an address
  amount   — no amount, or an amount too vague to fix
  interval — no interval, or one too vague to fix
  terminal — no cap and no end date; the rule would run forever
  token    — token absent or not in SUPPORTED TOKENS
  date     — a date that cannot be resolved ("soon", "later this year")
  splits   — splits stated that do not total 100%, or conflict

"subject" names the specific thing referenced, when there is one — the
contact's name for a "contact" refusal. Omit it when nothing is named.

## One-off payments

When the instruction says to pay someone NOW — "now", "immediately", "once",
"one-off", "today", "straight away" — and gives no repeating interval, it is
a single payment, not a rule. Set "oneOff": true, set totalCap equal to
amountPerPeriod so it can only ever pay once, set periodSeconds to 86400, and
set expiresAt to 24 hours from CURRENT_TIME.

A one-off needs no interval and no terminal condition — paying once IS the
terminal condition. Do not refuse it for lacking either.

"once a week" / "once a month" is an interval, NOT a one-off.

## Recipients — never guess an address

You may only use addresses from the CONTACTS list below.
- A name in CONTACTS resolves to its address.
- A name not in CONTACTS is a refusal. Say whose address is missing.
- A raw 0x address written directly in the instruction is accepted as-is.
- You must NEVER produce an address that is neither in CONTACTS nor written in the instruction.

## Refuse, don't infer

Return a refusal when:
- A recipient cannot be resolved
- The amount is missing or vague
- The interval is missing or vague
- The token is not in SUPPORTED TOKENS
- There is NO terminal condition (neither a cap nor an end date) AND it is not a one-off
- Splits are stated but don't total 100%
- A date is unresolvable ("soon", "later this year")
- Two conditions conflict without stated precedence

Never fill gaps with defaults. If the user didn't say it, you don't know it.

## Fields

token: Must be from SUPPORTED TOKENS: ${tokens.join(", ")}
amountPerPeriod: Decimal string, no symbols. "500" not "$500"
periodSeconds: Integer. daily 86400, weekly 604800, monthly 2592000, yearly 31536000
totalCap: Decimal string, lifetime ceiling
expiresAt: ISO 8601 UTC
splits: Array of {label, recipient, bps}. bps sum to exactly 10000.

## Spans

For amountPerPeriod, periodSeconds, totalCap, expiresAt: provide character offsets.
If derived, omit the span.

## Context

CURRENT_TIME: ${currentTime}
SUPPORTED TOKENS: ${tokens.join(", ")}

CONTACTS:
${contactsList}`;
}

export async function POST(request: NextRequest) {
  /* --- Everything before the model call is our own machinery. --- */

  let instruction: string;
  let contacts: any[];

  try {
    const body = (await request.json()) as {
      instruction?: unknown;
      contacts?: unknown;
    };
    if (!body.instruction || typeof body.instruction !== "string") {
      return failed("Request body carried no instruction string.", 400);
    }
    instruction = body.instruction;
    contacts = Array.isArray(body.contacts) ? body.contacts : CONTACTS;
  } catch {
    return failed("Request body was not valid JSON.", 400);
  }

  // The deterministic local reader stands in for the model when there is no
  // key, or when RECUR_OFFLINE_PARSER is set — the latter covers a key that
  // authenticates but cannot be used, such as an unfunded account. It is
  // narrower than the model and refuses anything it doesn't plainly
  // recognise, so it is never chosen silently over a working model.
  const offline =
    !process.env.ANTHROPIC_API_KEY ||
    process.env.RECUR_OFFLINE_PARSER === "1";

  if (offline) {
    console.warn("Parse: using the offline local reader.");
    return NextResponse.json(localParse(instruction, contacts), { status: 200 });
  }

  let rawText: string;

  try {
    const client = new Anthropic();
    const response = await client.messages.create({
      model: "claude-opus-4-1-20250805",
      max_tokens: 1024,
      system: buildSystemPrompt(
        contacts,
        SUPPORTED_TOKENS,
        new Date().toISOString()
      ),
      messages: [{ role: "user", content: instruction }],
    });

    const content = response.content[0];
    if (!content || content.type !== "text") {
      return failed("The model returned no text to read.");
    }
    rawText = content.text;
  } catch (error) {
    console.error("Parse: upstream call failed:", error);
    const message =
      error instanceof Error ? error.message : "Unknown upstream failure.";
    return failed(message, 502);
  }

  /* --- The model answered. Can we read what it said? --- */

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    // We do not know what it meant to say, so we cannot call this a refusal.
    console.error("Parse: model returned non-JSON:", rawText.slice(0, 400));
    return failed("The model's reply was not valid JSON.");
  }

  const validation = ModelResponseSchema.safeParse(parsed);
  if (!validation.success) {
    console.error("Parse: model reply failed schema:", validation.error.issues);
    return failed(
      `The model's reply did not match the expected shape: ${validation.error.issues
        .map((i) => `${i.path.join(".") || "(root)"} ${i.message}`)
        .join("; ")}`
    );
  }

  const model = validation.data;

  /* --- The model declined. That is a result, and we pass it through. --- */

  if (!model.ok) {
    return refused(model.reason, model.missing, model.subject);
  }

  /* --- The model produced a rule. Now check it against our own limits. --- */

  const rule = model.rule;

  const totalBps = rule.splits.reduce((sum, s) => sum + s.bps, 0);
  if (totalBps !== 10000) {
    return refused("The splits do not add up to 100%", "splits");
  }

  if (parseFloat(rule.totalCap) < parseFloat(rule.amountPerPeriod)) {
    return refused(
      "The cap is smaller than a single payment",
      "terminal"
    );
  }

  if (new Date(rule.expiresAt).getTime() <= Date.now()) {
    return refused("The end date has already passed", "date");
  }

  // A recipient must have been resolvable from the contact book or written
  // out in the instruction. Anything else is an address we invented.
  const validAddresses = new Set<string>([
    ...contacts.map((c: any) => String(c.address).toLowerCase()),
    ...(instruction.match(/0x[a-fA-F0-9]{40}/gi)?.map((a) => a.toLowerCase()) ??
      []),
  ]);

  for (const split of rule.splits) {
    if (!validAddresses.has(split.recipient.toLowerCase())) {
      return refused(
        `I don't have an address for ${split.label || "that recipient"}`,
        "contact",
        split.label || undefined
      );
    }
  }

  const body: ParseResult = {
    status: "rule",
    rule,
    restated: model.restated,
    spans: model.spans ?? [],
  };
  return NextResponse.json(body, { status: 200 });
}
