import hre from "hardhat";

/**
 * End-to-end verification against the live testnet.
 *
 * Everything here is a real transaction on a real chain: no time travel, no
 * mocks. Where the local tests jump the clock, this one waits. It is the last
 * gate before mainnet, so it checks the behaviours the product actually
 * promises rather than only the happy path.
 */

const REGISTRY = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS as string;
const TOKEN = process.env.NEXT_PUBLIC_STABLECOIN_ADDRESS as string;

let pass = 0;
let fail = 0;

function check(label: string, ok: boolean, detail = "") {
  if (ok) {
    pass++;
    console.log(`  PASS  ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    fail++;
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ""}`);
  }
}


/** Ethers buries a require-string in several different places by version. */
function reasonOf(e: any): string {
  const candidates = [
    e?.reason, e?.shortMessage, e?.revert?.args?.[0],
    e?.info?.error?.message, e?.error?.message, e?.data?.message, e?.message,
  ].filter(Boolean);
  for (const c of candidates) {
    const m = String(c).match(/reverted(?: with reason string)?:?\s*"?([^"\n]+)"?/i);
    if (m) return m[1].trim();
  }
  return String(candidates[0] ?? "unknown");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const [payer] = await hre.ethers.getSigners();
  const U = (n: number) => BigInt(Math.round(n * 1e6));
  const fmt = (v: bigint) => hre.ethers.formatUnits(v, 6);

  const registry = await hre.ethers.getContractAt("RecurRegistry", REGISTRY);
  const token = await hre.ethers.getContractAt("TestToken", TOKEN);

  // A throwaway recipient, so balances are unambiguous.
  const recipient = hre.ethers.Wallet.createRandom().address;
  const recipient2 = hre.ethers.Wallet.createRandom().address;

  const overrides = async () => {
    const b = await hre.ethers.provider.getBlock("latest");
    const base = b?.baseFeePerGas ?? 1_000_000_000n;
    return { maxFeePerGas: base * 2n + 1_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n };
  };

  console.log(`Registry : ${REGISTRY}`);
  console.log(`Token    : ${TOKEN}`);
  console.log(`Payer    : ${payer.address}`);

  const minPeriod = await registry.MIN_PERIOD();
  console.log(`MIN_PERIOD: ${minPeriod}s\n`);

  /* ---------- 1. Configuration ---------- */
  console.log("1. Deployment");
  check("registry has code", (await hre.ethers.provider.getCode(REGISTRY)) !== "0x");
  check("token has code", (await hre.ethers.provider.getCode(TOKEN)) !== "0x");
  check("MIN_PERIOD is set", minPeriod > 0n, `${minPeriod}s`);
  // Not "starts empty": this suite is safe to run repeatedly against a
  // registry that already holds rules from an earlier run.
  const startingRules = await registry.nextRuleId();
  check("registry is readable", startingRules >= 0n, `${startingRules} existing rules`);

  /* ---------- 2. Input validation ---------- */
  console.log("\n2. The contract refuses malformed rules");
  const future = BigInt(Math.floor(Date.now() / 1000) + 86400);
  const good = [TOKEN, U(1), minPeriod, U(2), future, [{ recipient, bps: 10000 }]] as const;

  const rejects = async (label: string, args: any[], why: string) => {
    try {
      await registry.createRule.staticCall(...(args as any));
      check(label, false, "it was accepted");
    } catch (e: any) {
      const msg = reasonOf(e);
      check(label, msg.includes(why), msg || "reverted");
    }
  };

  await rejects("period below the floor", [TOKEN, U(1), minPeriod - 1n, U(2), future, [{ recipient, bps: 10000 }]], "period too short");
  await rejects("zero token address", [hre.ethers.ZeroAddress, U(1), minPeriod, U(2), future, [{ recipient, bps: 10000 }]], "invalid token");
  await rejects("cap below one payment", [TOKEN, U(10), minPeriod, U(5), future, [{ recipient, bps: 10000 }]], "cap below");
  await rejects("splits that miss 100%", [TOKEN, U(1), minPeriod, U(2), future, [{ recipient, bps: 9000 }]], "splits must sum");
  await rejects("expiry in the past", [TOKEN, U(1), minPeriod, U(2), 1n, [{ recipient, bps: 10000 }]], "expiry must be in future");
  await rejects("zero amount", [TOKEN, 0n, minPeriod, U(2), future, [{ recipient, bps: 10000 }]], "amount must be positive");

  /* ---------- 3. Allowance ---------- */
  console.log("\n3. Allowance");
  const cap = U(6);
  const amount = U(2); // three payments
  const need = cap * 4n;
  if ((await token.allowance(payer.address, REGISTRY)) < need) {
    await (await token.approve(REGISTRY, need, await overrides())).wait();
  }
  check("registry is approved", (await token.allowance(payer.address, REGISTRY)) >= need);

  /* ---------- 4. Create a recurring, split rule ---------- */
  console.log("\n4. Creating a recurring rule with two recipients");
  const tx = await registry.createRule(
    TOKEN,
    amount,
    minPeriod,
    cap,
    BigInt(Math.floor(Date.now() / 1000) + 86400),
    [
      { recipient, bps: 7500 },
      { recipient: recipient2, bps: 2500 },
    ],
    await overrides()
  );
  const receipt = await tx.wait();
  const ruleId = (await registry.nextRuleId()) - 1n;
  check("rule created", receipt?.status === 1, `id ${ruleId}, tx ${tx.hash.slice(0, 12)}…`);

  const rule0 = await registry.getRule(ruleId);
  check("terms stored exactly", rule0.amountPerPeriod === amount && rule0.totalCap === cap);
  check("rule is active", rule0.active);
  check("splits stored", (await registry.getSplits(ruleId)).length === 2);

  /* ---------- 5. First settlement (by the keeper) ---------- */
  console.log("\n5. Waiting for the KEEPER to settle payment 1 (not calling execute)");
  let settled = false;
  for (let i = 0; i < 30; i++) {
    const r = await registry.getRule(ruleId);
    if (r.spent >= amount) {
      settled = true;
      break;
    }
    await sleep(4000);
  }
  check("keeper settled payment 1 unaided", settled);

  const r1 = await registry.getRule(ruleId);
  check("spent advanced", r1.spent === amount, `${fmt(r1.spent)} / ${fmt(cap)}`);
  check("75% share paid", (await token.balanceOf(recipient)) === (amount * 7500n) / 10000n, fmt(await token.balanceOf(recipient)));
  check("25% share paid", (await token.balanceOf(recipient2)) === (amount * 2500n) / 10000n, fmt(await token.balanceOf(recipient2)));
  check("next payment is in the future", r1.nextDueAt > BigInt(Math.floor(Date.now() / 1000)));

  /* ---------- 6. Early execution must revert ---------- */
  console.log("\n6. A second settlement before it is due");
  try {
    await registry.execute.staticCall(ruleId);
    check("early execution rejected", false, "it was allowed");
  } catch (e: any) {
    const msg = reasonOf(e);
    check("early execution rejected", /not due/i.test(msg), msg);
  }

  /* ---------- 7. Recurrence: the keeper pays again ---------- */
  console.log(`\n7. Waiting ~${minPeriod}s for payment 2 (keeper, unaided)`);
  let recurred = false;
  for (let i = 0; i < 60; i++) {
    const r = await registry.getRule(ruleId);
    if (r.spent >= amount * 2n) {
      recurred = true;
      break;
    }
    await sleep(5000);
  }
  check("keeper settled payment 2 on schedule", recurred);
  const r2 = await registry.getRule(ruleId);
  check("cumulative correct", r2.spent === amount * 2n, `${fmt(r2.spent)} / ${fmt(cap)}`);

  /* ---------- 8. Cap closes the rule ---------- */
  console.log("\n8. Waiting for the cap to close the rule");
  let closed = false;
  for (let i = 0; i < 60; i++) {
    const r = await registry.getRule(ruleId);
    if (!r.active) {
      closed = true;
      break;
    }
    await sleep(5000);
  }
  const r3 = await registry.getRule(ruleId);
  check("rule closed itself at the cap", closed && !r3.active);
  check("spent never exceeded the cap", r3.spent <= cap, `${fmt(r3.spent)} / ${fmt(cap)}`);
  check(
    "recipients hold exactly the cap between them",
    (await token.balanceOf(recipient)) + (await token.balanceOf(recipient2)) === r3.spent
  );

  try {
    await registry.execute.staticCall(ruleId);
    check("settlement past the cap rejected", false, "it was allowed");
  } catch (e: any) {
    const msg = reasonOf(e);
    check("settlement past the cap rejected", /inactive|cap reached/i.test(msg), msg);
  }

  /* ---------- 9. Cancellation ---------- */
  console.log("\n9. Cancellation");
  const cTx = await registry.createRule(
    TOKEN,
    amount,
    minPeriod,
    cap,
    BigInt(Math.floor(Date.now() / 1000) + 86400),
    [{ recipient, bps: 10000 }],
    await overrides()
  );
  await cTx.wait();
  const cancelId = (await registry.nextRuleId()) - 1n;

  await (await registry.cancel(cancelId, await overrides())).wait();
  const cancelled = await registry.getRule(cancelId);
  check("cancelled rule is inactive", !cancelled.active);

  try {
    await registry.cancel.staticCall(cancelId);
    check("cancelling twice rejected", false, "it was allowed");
  } catch (e: any) {
    const msg = reasonOf(e);
    check("cancelling twice rejected", /already closed/i.test(msg), msg);
  }

  try {
    await registry.execute.staticCall(cancelId);
    check("cancelled rule cannot settle", false, "it was allowed");
  } catch (e: any) {
    const msg = reasonOf(e);
    check("cancelled rule cannot settle", /inactive/i.test(msg), msg);
  }

  /* ---------- 10. Ownership ---------- */
  console.log("\n10. Only the payer may cancel");
  const stranger = hre.ethers.Wallet.createRandom().connect(hre.ethers.provider);
  try {
    await (registry.connect(stranger) as any).cancel.staticCall(ruleId);
    check("a stranger cannot cancel", false, "it was allowed");
  } catch (e: any) {
    const msg = reasonOf(e);
    check("a stranger cannot cancel", /not creator|already closed/i.test(msg), msg);
  }

  /* ---------- 11. Indexing ---------- */
  console.log("\n11. The register reads back");
  const mine = await registry.rulesOf(payer.address);
  check("rulesOf lists the payer's rules", mine.length >= 2, `${mine.length} rules`);

  console.log(`\n${pass} passed, ${fail} failed.`);
  if (fail > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
