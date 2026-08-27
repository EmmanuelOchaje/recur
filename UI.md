# Recur — Interface Specification

---

## The premise

Four screens. One of them matters.

**Review** is where a human decides whether a machine understood them well enough to move money permanently. Everything else — input, contacts, dashboard — exists to get someone to that screen and to show them what happened after it.

Design accordingly. Review gets the craft budget.

---

## Direction

**Institutional, not crypto.**

Every other project in the room will be dark, neon-accented, glassmorphic. Go the opposite way: cream or bone background, near-black text, one restrained accent, a real serif for prose and monospace for anything numeric.

This isn't taste for its own sake. The product's claim is that a language model can be trusted near money because it is bounded and reviewable. Something that reads like a banking mandate makes that argument before a word is spoken. A neon dashboard undermines it.

```
--paper      #FAF8F3    background
--ink        #1A1A18    primary text
--ink-soft   #6B6862    secondary
--rule       #E2DDD2    hairlines
--accent     #1F4D3D    single accent, deep green
--warn       #8A4B2A    refusal / irreversible
```

Serif for the restatement and headings. Monospace for addresses, amounts, dates. Sans for controls. Hairline rules instead of card borders and shadows. Whitespace instead of containers.

---

## Screen 1 — Instruction

A single textarea. No fields, no dropdowns, no date pickers.

The absence of a form is the argument the product is making, so the screen has to make it visibly. One input, one button, three example instructions below it as clickable text.

**Ghost panel.** As the user types, a muted panel beside the input populates in real time with whatever is recognisable so far — amount, interval, names. Understanding appears to form as they write. This is decorative, done client-side with a regex pass, and is never used for the actual parse. It just tells them the machine is listening.

---

## Screen 2 — Review

The screen the whole product exists for.

### Layout, top to bottom

**1. Their sentence, verbatim.** Set small, in the serif, exactly as typed.

**2. The restatement.** Set large, in the serif, as prose. This is what the contract will actually do, in plain language. It sits above the structured data because a person can catch a wrong parse faster from a sentence than from a table.

**3. Span highlighting.** Hovering any structured field lights up the exact words in their sentence that produced it.

> Hover `3000 total` → *"max 3000 total"* glows in the original.

This is the strongest trust device available to you. It proves, field by field, that nothing was invented. Fields with no span — values you derived rather than read — are marked plainly:

```
Expiry        26 Feb 2027        derived — you gave a cap, not a date
```

Nobody in that room will have this. Build it.

**4. The rule as a paragraph.** Render the rule as a sentence with the variables as inline chips rather than as a form:

> Every **30 days**, pay **500 USDC**, split between **Ada 50%**, **Bello 30%**, **Chidi 20%**, until **3000 total** or **31 Dec 2026**.

They wrote a sentence. They get back a sentence. The symmetry is the thesis rendered.

**5. Recipients table.** Monospace. Label, full address, percentage, actual amount per cycle. Full addresses, never truncated — this is the last chance to catch a wrong one.

**6. The forward ledger.** Every future payment, laid out, scrollable:

```
26 Sep    500    Ada 250 · Bello 150 · Chidi 100     500 / 3000
26 Oct    500    Ada 250 · Bello 150 · Chidi 100    1000 / 3000
26 Nov    500    Ada 250 · Bello 150 · Chidi 100    1500 / 3000
26 Dec    500    Ada 250 · Bello 150 · Chidi 100    2000 / 3000
26 Jan    500    Ada 250 · Bello 150 · Chidi 100    2500 / 3000
26 Feb    500    Ada 250 · Bello 150 · Chidi 100    3000 / 3000
          ─────────── cap reached · rule ends ───────────
```

Don't describe the terminal condition. Show where it stops. When a cap and an expiry compete, the one that fires first is simply the one reached first while scrolling — no explanation needed.

**7. The immutability diff.** Immediately above the approve button:

```
BECOMES PERMANENT              CAN STILL CHANGE
Recipients                     Nothing.
Split                          You can cancel. That is all.
Amount per period
Cap
Expiry
```

Nobody does this. It turns "sign this transaction" from a leap into an informed act, and makes the immutability property tangible instead of a claim in a README.

**8. Actions.** Reject is a plain text link. Approve is the only filled element on the page. Approve requires the wallet signature.

---

## Screen 3 — Refusal

A designed state, not red error text.

```
        I won't guess this one.

        You said "pay Sam." I don't have an address
        for Sam, and I'm not going to invent one.

        [ Add Sam to contacts ]    [ Rewrite ]
```

Set in the serif, centred, generous space, `--warn` used sparingly. The tone is a careful assistant declining, not a system failing.

This screen carries real weight in the demo. It's the visible proof that the model is constrained, and it should feel like the most considered screen in the app rather than the least.

---

## Screen 4 — Dashboard

Active rules as receipt-roll entries. Monospace, aligned, chronological.

Per rule:
- the restatement as the title
- **cap as a depleting quantity**, not a progress bar — a bar is abstract, a draining volume is felt
- next payment countdown, live
- execution history from contract events
- cancel, requiring a press-and-hold rather than a click

Reversible actions get buttons. Irreversible ones should cost a moment.

---

## Contacts

Deliberately plain: label, address, save. Nothing clever.

But it's load-bearing — it's the mechanism that makes "never guess an address" enforceable rather than aspirational. When a refusal is caused by a missing contact, route directly into this screen with the name pre-filled, then return to the instruction with the original text intact.

---

## VibeCurb application

Install the constraint skills before writing frontend code:

```bash
npx vibecurb-cli add pixel-perfect
npx vibecurb-cli add awwwards-hero
npx vibecurb-cli add awwwards-motion
```

| Skill | Screen | What it's protecting against |
|---|---|---|
| `awwwards-hero` | Instruction | The single-input screen looking empty rather than deliberate |
| `pixel-perfect` | Review | Eight-plus fields, a restatement, derived values and two competing actions flattening into identical cards |
| `awwwards-motion` | Ledger, cap, refusal | Transitions that feel mechanical rather than considered |
| `visual-redesign` | Dashboard | Final pass once behaviour is correct |

**Spend the constraint budget on Review.** It carries the most information density and the highest stakes, and unconstrained generation will give every element the same visual weight. It must read at a glance which parts are the money, which are the limits, and which action cannot be undone.

---

## Motion

Restrained. This is a document, not a dashboard.

- Ghost panel fields fade in as recognised, no bounce
- Span highlight is an instant background change, no transition
- Ledger rows stagger in at 20ms intervals, once
- The cap volume depletes over ~400ms on execution
- Refusal fades in slowly, around 300ms — it should feel like a considered pause, not a rejection snapping into place

Nothing pulses. Nothing glows. No gradients in motion.

---

## Build order

If time runs short, this is the order to cut from the bottom:

1. Instruction input + parse
2. Review: restatement, recipients, approve
3. Refusal screen
4. **Forward ledger**
5. **Span highlighting**
6. Immutability diff
7. Dashboard with cap depletion
8. Ghost panel

Four and five are the two things nobody else will have. Protect them above the dashboard.
