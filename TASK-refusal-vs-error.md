# Task: separate refusal from error

The parse screen currently renders one state for two different things. Split them.

---

## The distinction

**A refusal** is the model working correctly. It read the instruction, found something missing or ambiguous, and declined to guess. The API call succeeded. `ok: false` came back with a `reason`.

Example: the user wrote "pay Sam 200 USDC monthly" and Sam is not in contacts.

**An error** is our code failing. The network call died, the model returned unparseable JSON, zod validation threw, the API key is wrong, we hit a rate limit. The user's instruction was never evaluated.

These currently share a screen. The screen is written in refusal language — "RECUR DOES NOT GUESS AT MONEY", "A refusal is a result, not a failure" — but the headline reads "Failed to parse instruction", which is error language. So a crash is being presented as a principled stand.

Refusal is the product's central claim. It must never be shown for something that is actually a bug.

---

## What to change

### 1. Return type

The parse route must distinguish three outcomes, not two:

```ts
type ParseResult =
  | { status: 'rule';    rule: Rule; restated: string; spans: Span[] }
  | { status: 'refused'; reason: string; missing?: 'contact' | 'amount' | 'interval' | 'terminal' | 'token' | 'date' | 'splits'; subject?: string }
  | { status: 'error';   message: string }
```

- `refused` only when the model returned `ok: false`, or when server validation failed in a way that is genuinely the user's input being incomplete.
- `error` for everything else: fetch failure, non-200 from the API, JSON parse failure, schema mismatch, missing env var, timeout.
- If the model returns malformed JSON, that is `error`, not `refused`. We do not know what it meant to say.

`subject` carries the specific thing referenced — the contact name, for instance — so the UI can offer a targeted action.

### 2. Refusal screen

Keep the current visual design. It is correct and should not be redrawn.

Change the content:

- **Eyebrow**: `RECUR DOES NOT GUESS AT MONEY` — keep.
- **Headline**: the model's actual reason, set in the serif. Not a generic string.
  - "I don't have an address for Sam"
  - "No amount was given"
  - "This rule has no way to stop"
- **Body**: one sentence of consequence, then one of remedy.
  - "Nothing was drafted and nothing was signed. Add Sam to your contacts and the instruction will be read again."
- **Primary action**: depends on `missing`.
  - `contact` → `ADD {SUBJECT} TO CONTACTS`, routing to the contacts screen with the name prefilled
  - anything else → `REWRITE THE INSTRUCTION`
- **Secondary action**: always `REWRITE THE INSTRUCTION` when it is not the primary.
- **Footer**: `A REFUSAL IS A RESULT, NOT A FAILURE` — keep.

The word "failed" must not appear anywhere on this screen.

When returning to the instruction input, the user's original text must still be there, unchanged and focused.

### 3. Error screen

A separate, quieter component. Do not reuse the refusal styling.

- Same paper background, same typography scale, but no green header block and no ticket notch. It is not a document — it is an interruption.
- **Headline**: "Something broke on our end" — plain, in the serif.
- **Body**: "Your instruction wasn't read. Nothing was drafted and nothing was signed. Try again."
- **Action**: `TRY AGAIN`, which re-submits the same instruction rather than clearing it.
- Show the technical `message` only in a collapsed `details` element labelled "Technical detail", using `--ink-soft`, monospace, small.
- No eyebrow, no footer aphorism. Do not use "RECUR DOES NOT GUESS AT MONEY" here. Nothing was guessed at because nothing was read.

### 4. Copy rules

- Refusal speaks in the first person about a decision it made: "I don't have", "I won't".
- Error speaks about the system, not the model: "Something broke", "your instruction wasn't read".
- Never use "failed" or "error" on the refusal screen.
- Never use "refuse", "guess", or "drafted" on the error screen.

---

## Acceptance

- "Pay Sam 200 USDC monthly, max 1200" with Sam absent from contacts → refusal screen, headline names Sam, primary action adds Sam to contacts.
- "Pay Ada 200 USDC monthly" (no cap, no expiry) → refusal screen, headline says the rule has no way to stop, primary action rewrites.
- Anthropic API key removed from env → error screen, not refusal.
- Network disconnected → error screen, not refusal.
- Model returns text that is not JSON → error screen, not refusal.
- In every case above, nothing is written onchain and no wallet prompt appears.
