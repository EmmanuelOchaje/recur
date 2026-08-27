# Recur — Bulk Contact Import

A second, separate parser. Its only job is turning a pasted blob into label→address pairs.

---

## Why it is a separate parser

The rule parser is forbidden from ever producing an address that isn't already in contacts. That constraint is what makes the whole system safe, and it must not be softened to accommodate importing.

So importing is a different operation with a different prompt, a different screen, and a different confirmation step. Contacts get established first. Rules reference them afterwards. The two never mix in one call.

---

## Input formats to accept

People paste from wherever they already keep this. All of these should work:

**Interleaved — safest**
```
Ada 0xAda...4f2
Bello 0x8be...1c7
Chidi 0xc41...9a0
```

**Delimited**
```
Ada, 0xAda...4f2
Bello | 0x8be...1c7
Chidi: 0xc41...9a0
```

**Pasted from a spreadsheet (tabs)**
```
Ada	0xAda...4f2
Bello	0x8be...1c7
```

**Prose**
```
Ada is 0xAda...4f2, Bello is 0x8be...1c7, and pay Chidi at 0xc41...9a0
```

**Reversed order**
```
0xAda...4f2 Ada
0x8be...1c7 Bello
```

**Two separate blocks — dangerous, handle carefully**
```
Ada
Bello
Chidi

0xAda...4f2
0x8be...1c7
0xc41...9a0
```

---

## The block format problem

Two-block input is the one that can quietly send money to the wrong person.

If the counts match, positional pairing looks obviously correct — and is obviously correct *only if the user's two lists were in the same order*. There is no way to verify that from the text. A user who sorted one list and not the other gets a silent, plausible-looking mismatch, and every payment afterwards goes to the wrong address.

So: accept it, but never treat it as confirmed. Flag every pair from a block-format import as `positional`, and make the review screen say so loudly. The user has to confirm the alignment themselves, pair by pair.

If the counts don't match, refuse outright and say by how many.

---

## Parser prompt

````
You convert a pasted block of text into a list of payment contacts. Each
contact is a display label and an Ethereum address.

You do not create rules and you do not move money. You only produce a list
that a human reviews before saving.

Return raw JSON. No prose, no markdown fences.

SUCCESS:
{
  "ok": true,
  "format": "interleaved" | "delimited" | "prose" | "positional",
  "contacts": [
    { "label": "Ada",   "address": "0xAda...4f2", "confidence": "high" },
    { "label": "Bello", "address": "0x8be...1c7", "confidence": "high" }
  ],
  "warnings": [
    "Names and addresses were in separate blocks. Pairing is by position — check each row."
  ]
}

REFUSAL:
{ "ok": false, "reason": "Found 5 names but 4 addresses." }

## Rules

- Every address must appear VERBATIM in the input. Never correct, complete,
  checksum, or reconstruct one. If an address looks truncated or malformed,
  keep it exactly as written and mark that contact "low" confidence.
- Never invent a label. If an address has no name near it, use the address
  itself as the label and mark it "low".
- Preserve the order the contacts appear in the input.
- Duplicate labels with different addresses: refuse and name the label.
- Duplicate addresses with different labels: include both, warn.

## Format detection

interleaved  each line holds one name and one address, in any order
delimited    same, separated by comma, pipe, colon, tab or dash
prose        running text with names and addresses mixed in
positional   names and addresses appear in SEPARATE groups

## Positional input

Only pair by position when the count of names exactly equals the count of
addresses. If they differ, refuse and state both counts.

When you do pair positionally:
- set "format": "positional"
- mark every contact "medium" confidence, never "high"
- always add the warning about position-based pairing

You cannot verify that the two lists were in the same order. Say so rather
than implying certainty you don't have.

## Confidence

high    name and address on the same line or clearly adjacent in prose
medium  paired by position across separate blocks
low     malformed address, missing name, or anything you are unsure of

## Refuse when

- No valid address is present at all
- Counts mismatch in positional input
- The same label maps to two different addresses
- The input is a payment instruction rather than a contact list —
  say: "This looks like a payment rule, not a contact list."
````

---

## Server validation

```ts
const Contact = z.object({
  label: z.string().min(1).max(40),
  address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
  confidence: z.enum(['high', 'medium', 'low']),
});
```

Then:

```
every address appears verbatim in the original input   ← the important one
no duplicate labels within the batch
no label collides with an existing saved contact (or prompt to overwrite)
checksum each address, flag any that fail
```

**The verbatim check is the one that matters.** Substring-match every returned address against the raw pasted text. If it isn't there character for character, the model altered or invented it — drop it and surface a refusal. Never save an address the user did not literally type.

---

## Review screen

Same principle as rule review: nothing saves until a human confirms.

```
  IMPORTED 5 CONTACTS                    format: positional

  ⚠  Names and addresses were in separate blocks.
     I paired them by position. Check each row.

  ┌──────────────────────────────────────────────────┐
  │ Ada      0xAda…4f2   ●●● │  edit  ✕              │
  │ Bello    0x8be…1c7   ●●● │  edit  ✕              │
  │ Chidi    0xc41…9a0   ●●○ │  edit  ✕              │
  │ Dele     0xd0e…2b8   ●●○ │  edit  ✕              │
  │ Emeka    0xe11…7f3   ●○○ │  edit  ✕   malformed  │
  └──────────────────────────────────────────────────┘

              [ Save 5 contacts ]     [ Cancel ]
```

- Full addresses, never truncated in the actual UI
- Confidence as three dots, `--warn` coloured at low
- Every row editable and removable before saving
- Positional imports show the warning banner permanently, not as a dismissable toast
- Low-confidence rows are visually distinct enough that skipping them takes deliberate effort

---

## Where this lands in the demo

It adds a strong beat early on. Paste five contacts in a messy format, watch them resolve into a clean table, save. Then write one sentence that pays all five in different proportions.

The contrast is the pitch: **five recipients, one sentence, no form.** A judge who has ever set up a multi-recipient payment anywhere else understands immediately what was skipped.

Keep the positional warning visible during the demo rather than using a clean interleaved paste. Showing the system flag its own uncertainty is worth more than showing it look confident.
