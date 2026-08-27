"use client";

import Link from "next/link";
import { Doc, Field, Dash, Barcode, Serial, Caption } from "@/components/doc/Document";
import { Reveal } from "@/components/doc/Reveal";
import {
  IconAmount,
  IconCadence,
  IconRecipient,
  IconCap,
  IconWarn,
  IconLedger,
  IconPen,
  IconTx,
  IconPerson,
} from "@/components/doc/icons";

// Read from the environment rather than pinned here, so the page can never
// advertise an address the app no longer uses.
const REGISTRY =
  process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ??
  "0xc159221Ec5F9786604f0975a5cFEfe64268ca808";
const TOKEN =
  process.env.NEXT_PUBLIC_STABLECOIN_ADDRESS ??
  "0x84E23CB9482698AbA5D542f2405923bD9cD0b42e";
const EXPLORER = "https://testnet-explorer.hsk.xyz";


const FAQS: Array<{ q: string; a: string }> = [
  {
    q: "What actually happens when I sign?",
    a: "Two things, in one sitting. You approve the token allowance the rule needs — never more than its cap — and you write the rule itself to the contract. After that, no further approval is asked of you, and none can be.",
  },
  {
    q: "Can the amount or the recipient change afterwards?",
    a: "No. Amount, cadence, recipients, shares and cap are fixed at the moment you sign and cannot be altered by anyone, including you. If you want different terms you cancel and write a new rule. This is the whole point: a rule you can quietly widen later is not a guarantee.",
  },
  {
    q: "Who actually sends the payments?",
    a: "A keeper — an ordinary process that watches for rules that have fallen due and asks the contract to settle them. Blockchains have no timers, so something outside the contract has to knock on the door. The keeper pays the gas to do it.",
  },
  {
    q: "So I have to trust the keeper?",
    a: "No, and that is the important part. Settling a payment takes no permission: anyone can trigger a rule that is genuinely due, and nobody can trigger anything else. The keeper cannot change an amount, redirect a payment, or pay early — the contract refuses. If our keeper stops, your payments are delayed, never lost, and the recipient can settle the rule themselves.",
  },
  {
    q: "Can Recur move my money on its own?",
    a: "No. The language model only turns your sentence into a draft; it never holds a key, signs anything, or touches funds. Money moves only against a rule you personally signed, and only within the limits that rule fixed.",
  },
  {
    q: "What if it misreads what I wrote?",
    a: "You see the restatement, the exact terms, and every future payment before you sign — nothing commits until you approve it. And when an instruction is ambiguous or incomplete, Recur refuses it and says what was missing rather than guessing at a sensible default.",
  },
  {
    q: "What happens when the cap is reached?",
    a: "The rule closes itself. The final payment deactivates it automatically, so it cannot be settled again. You do not have to remember to stop it.",
  },
  {
    q: "Can I cancel? Can I get money back?",
    a: "You can cancel at any time, alone, without anyone's agreement — and cancelling stops every future payment. It cannot claw back what has already been sent. On-chain payments are final once settled.",
  },
  {
    q: "Which token does it pay in?",
    a: "Any ERC-20. On this testnet it uses a stand-in USDC with an open faucet. Native HSK is not supported yet: the contract moves money with ERC-20 transfers, and a chain's native coin needs a different mechanism.",
  },
  {
    q: "What does it cost?",
    a: "Only network gas. There is no protocol fee. Each settlement on this testnet costs a fraction of a cent, paid by whoever triggers it.",
  },
  {
    q: "Is this production software?",
    a: "No. It runs on HashKey Chain Testnet, the token is a stand-in with no value, and the contract has not been audited. Treat it as a working demonstration of the idea, not somewhere to put real money.",
  },
];

/* ------------------------------------------------------------------ */

function Section({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="py-16 border-t border-[var(--rule)]">
      <Reveal>
        <Caption>{label}</Caption>
        <h2 className="font-display text-[38px] leading-tight tracking-tight text-[var(--ink)] mt-3 mb-8 max-w-2xl">
          {title}
        </h2>
        {children}
      </Reveal>
    </section>
  );
}

export default function Landing() {
  return (
    <main className="min-h-screen bg-[var(--sheet)]">
      <div className="relative overflow-hidden">
        {/* The wordmark, cropped, as on every other surface */}
        <div className="wordmark" aria-hidden>
          <div className="wordmark-a">Recur</div>
          <div className="wordmark-b">RULE</div>
          <div className="wordmark-c">Signed</div>
        </div>

        <div className="relative max-w-5xl mx-auto px-6 sm:px-10">
          {/* ---------------- Masthead ---------------- */}
          <header className="pt-16 pb-4 flex items-center justify-between gap-6">
            <span className="font-display text-[26px] tracking-tight text-[var(--accent)]">
              Recur
            </span>
            <nav className="flex items-center gap-6">
              <a href="#how" className="caption hover:text-[var(--accent)]">
                How it works
              </a>
              <a href="#live" className="caption hover:text-[var(--accent)]">
                Live
              </a>
              <Link href="/app" className="btn btn-inline">
                Open the app
              </Link>
            </nav>
          </header>

          {/* ---------------- Hero ---------------- */}
          <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)] gap-12 items-center py-16 screen-enter">
            <div>
              <h1 className="font-display text-[clamp(44px,6vw,76px)] leading-[1.05] tracking-tight text-[var(--ink)]">
                Say the payment
                <br />
                rule once.
                <br />
                <span className="text-[var(--accent)]">Sign it once.</span>
              </h1>

              <p className="text-[15px] leading-[1.9] text-[var(--ink-soft)] mt-7 max-w-lg">
                Recur turns a sentence into a recurring payment a smart contract
                enforces. Write it in your own words, read exactly what it
                commits you to, and approve it a single time. After that the
                terms are permanent — no later instruction can widen them.
              </p>

              <div className="flex flex-wrap gap-4 mt-9">
                <Link href="/app" className="btn btn-inline">
                  Draft a rule
                </Link>
                <a
                  href={`${EXPLORER}/address/${REGISTRY}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-quiet btn-inline"
                >
                  View the contract
                </a>
              </div>

              <p className="caption mt-7">
                Live on HashKey Chain Testnet · Chain 133
              </p>
            </div>

            {/* The receipt, as the product's own object */}
            <div className="lg:pl-4">
              <Doc
                title="RULE ACTIVE"
                subtitle="COMMITTED ON-CHAIN · IRREVERSIBLE"
              >
                <div className="grid grid-cols-2 gap-x-5 gap-y-7">
                  <Field
                    icon={<IconAmount />}
                    label="Amount"
                    value="500 USDC"
                    sub="PER PAYMENT"
                  />
                  <Field
                    icon={<IconCadence />}
                    label="Cadence"
                    value="MONTHLY"
                    sub="ON THE 1ST"
                  />
                  <div className="col-span-2">
                    <Field
                      icon={<IconRecipient />}
                      label="Recipient"
                      value="3 RECIPIENTS"
                      sub="ADA 50% · BELLO 30% · CHIDI 20%"
                      small
                    />
                  </div>
                </div>

                <Dash className="my-6" />

                <div className="grid grid-cols-2 gap-x-5 gap-y-7">
                  <Field
                    icon={<IconCap />}
                    label="Total cap"
                    value="3,000 USDC"
                    sub="6 PAYMENTS"
                  />
                  <Field
                    icon={<IconTx />}
                    label="Transaction"
                    value="0x5afc…8630"
                    sub="RECORDED ON-CHAIN"
                    small
                  />
                  <div className="col-span-2 permanent">
                    <IconWarn />
                    <span>
                      Amount, cadence, recipients and cap are permanent. Only
                      cancellation remains available to you.
                    </span>
                  </div>
                </div>

                <div className="flex items-end justify-between gap-5 mt-7">
                  <Barcode seed="recur-landing-specimen" />
                  <Serial label="Rule" value="001" />
                </div>
              </Doc>
              <p className="caption text-center mt-4">
                Specimen · every rule prints one like it
              </p>
            </div>
          </div>

          {/* ---------------- How it works ---------------- */}
          <div id="how">
            <Section
              label="How it works"
              title="Four steps, and only one of them asks anything of you."
            >
              <div className="space-y-5">
                {[
                  {
                    n: "01",
                    icon: <IconPen />,
                    h: "Write it plainly",
                    p: "“Split 500 USDC monthly between Ada 50%, Bello 30%, Chidi 20% — stop after 3000 total.” Ordinary language, no forms, no fields.",
                  },
                  {
                    n: "02",
                    icon: <IconLedger />,
                    h: "Read what it commits you to",
                    p: "Recur restates the rule, highlights which words became which terms, and prints a forward ledger of every payment it will ever make — with the cap it stops at.",
                  },
                  {
                    n: "03",
                    icon: <IconTx />,
                    h: "Sign once",
                    p: "One signature writes the rule to the contract. From that moment the amount, cadence, recipients and cap are fixed. Cancelling is the only power you keep.",
                  },
                  {
                    n: "04",
                    icon: <IconCadence />,
                    h: "It pays itself",
                    p: "A keeper settles each payment as it falls due, and every settled payment prints a receipt. You are not asked to approve anything again.",
                  },
                ].map((s) => (
                  <div
                    key={s.n}
                    className="grid sm:grid-cols-[70px_minmax(0,1fr)] gap-5 py-5 border-b border-dashed border-[var(--rule)]"
                  >
                    <div className="font-display text-[30px] leading-none text-[var(--accent)] opacity-40">
                      {s.n}
                    </div>
                    <div>
                      <div className="field-label mb-2">
                        {s.icon}
                        Step {s.n}
                      </div>
                      <h3 className="font-display text-[23px] leading-snug text-[var(--ink)] mb-2">
                        {s.h}
                      </h3>
                      <p className="text-[13px] leading-[1.9] text-[var(--ink-soft)] max-w-2xl">
                        {s.p}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Section>
          </div>

          {/* ---------------- Refusal ---------------- */}
          <Section
            label="The principle"
            title="Recur refuses rather than guesses."
          >
            <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] gap-10 items-start">
              <div className="space-y-5 text-[14px] leading-[2] text-[var(--ink-soft)] max-w-xl">
                <p>
                  If an instruction is missing an amount, an interval, or a way
                  to stop — or names someone whose address it does not hold —
                  Recur declines it and says exactly what was absent. It never
                  fills a gap with a sensible default, because a sensible
                  default about money is still a guess about money.
                </p>
                <p>
                  A refusal is a result, not a failure. It is also kept strictly
                  separate from things going wrong: when a network call fails or
                  a service is unreachable, Recur says so plainly instead of
                  dressing a bug up as a principled stand.
                </p>
              </div>

              <Doc title="NOT DRAFTED" subtitle="READ AND DECLINED">
                <div className="permanent">
                  <IconWarn />
                  <span>Recur does not guess at money</span>
                </div>
                <p className="font-display text-[26px] leading-snug mt-5 text-[var(--ink)]">
                  This rule has no way to stop
                </p>
                <Dash className="my-5" />
                <p className="text-[12px] leading-relaxed text-[var(--ink-soft)]">
                  Nothing was drafted and nothing was signed. Give it a cap or
                  an end date, and the instruction will be read again.
                </p>
              </Doc>
            </div>
          </Section>

          {/* ---------------- Guarantees ---------------- */}
          <Section
            label="What the contract guarantees"
            title="Not promises. Conditions the code will not let you break."
          >
            <div className="grid sm:grid-cols-2 gap-x-10 gap-y-8">
              {[
                ["A payment cannot come early", "Each settlement is refused until its due time has genuinely passed."],
                ["A rule cannot exceed its cap", "The total is fixed at signing. Reaching it closes the rule automatically."],
                ["Terms cannot be widened", "Amount, cadence, recipients and shares are immutable once written."],
                ["Shares must be exact", "Splits are rejected unless they sum to precisely 100%."],
                ["You can always stop it", "Cancellation belongs to the payer alone, and needs nobody's agreement."],
                ["Nobody needs trusting", "Settlement is permissionless — anyone can trigger a due payment, and no one can trigger anything else."],
              ].map(([h, p]) => (
                <div key={h} className="flex gap-4">
                  <span className="text-[var(--accent)] mt-1">▪</span>
                  <div>
                    <h3 className="text-[14px] font-bold text-[var(--ink)] mb-1">
                      {h}
                    </h3>
                    <p className="text-[13px] leading-[1.9] text-[var(--ink-soft)]">
                      {p}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          {/* ---------------- Live ---------------- */}
          <div id="live">
            <Section
              label="Deployed"
              title="Running on HashKey Chain Testnet, today."
            >
              <div className="grid md:grid-cols-2 gap-6">
                <Doc title="REGISTRY" subtitle="THE RULE CONTRACT" serial="133">
                  <div className="field-label">
                    <IconTx />
                    Address
                  </div>
                  <a
                    href={`${EXPLORER}/address/${REGISTRY}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-[12px] leading-relaxed break-all mt-3 text-[var(--accent)] underline underline-offset-4"
                  >
                    {REGISTRY}
                  </a>
                  <Dash className="my-5" />
                  <p className="text-[12px] leading-[1.9] text-[var(--ink-soft)]">
                    Holds every rule and enforces it, and refuses anything the
                    signed terms do not allow.
                  </p>
                </Doc>

                <Doc title="TEST TOKEN" subtitle="STAND-IN STABLECOIN" serial="USD">
                  <div className="field-label">
                    <IconAmount />
                    Address
                  </div>
                  <a
                    href={`${EXPLORER}/address/${TOKEN}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-[12px] leading-relaxed break-all mt-3 text-[var(--accent)] underline underline-offset-4"
                  >
                    {TOKEN}
                  </a>
                  <Dash className="my-5" />
                  <p className="text-[12px] leading-[1.9] text-[var(--ink-soft)]">
                    Six decimals, with an open faucet so any wallet can try the
                    app. Testnet only — it stands in for a real stablecoin.
                  </p>
                </Doc>
              </div>

              <div className="permanent mt-8">
                <IconWarn />
                <span>
                  Testnet software. The token is a stand-in with no value, and
                  the contract has not been audited.
                </span>
              </div>
            </Section>
          </div>

          {/* ---------------- FAQ ---------------- */}
          <Section
            label="Questions"
            title="What people ask before they sign anything."
          >
            <div className="max-w-3xl">
              {FAQS.map(({ q, a }) => (
                <details key={q} className="faq-item">
                  <summary>{q}</summary>
                  <div className="faq-answer">{a}</div>
                </details>
              ))}
            </div>

            <p className="caption mt-8">
              Still unsure? Read the contract — it is the only thing that
              actually decides.
            </p>
          </Section>

          {/* ---------------- CTA ---------------- */}
          <section className="py-20 border-t border-[var(--rule)]">
            <Reveal className="max-w-xl">
              <h2 className="font-display text-[40px] leading-tight tracking-tight text-[var(--ink)]">
                Write one sentence.
                <br />
                See everything it will ever do.
              </h2>
              <div className="flex flex-wrap gap-4 mt-8">
                <Link href="/app" className="btn btn-inline">
                  Draft a rule
                </Link>
                <Link href="/app" className="btn btn-quiet btn-inline">
                  See the register
                </Link>
              </div>
            </Reveal>
          </section>

          {/* ---------------- Footer ---------------- */}
          <footer className="py-10 border-t border-[var(--rule)] flex flex-wrap items-center justify-between gap-4">
            <Caption>
              Recur · A rule, once committed, cannot be widened by any later
              instruction
            </Caption>
            <span className="caption flex items-center gap-2">
              <IconPerson className="w-3 h-3" />
              Chain 133 · HashKey Testnet
            </span>
          </footer>
        </div>
      </div>
    </main>
  );
}
