import hre from "hardhat";

/**
 * Verifies the catch-up fix on the live testnet, with real elapsed time.
 *
 * The keeper must be stopped before running this, so the rule genuinely
 * falls several periods behind. On the old contract this let the whole cap
 * drain in one burst; on the fixed contract exactly one payment may settle,
 * and the next is a full period away.
 */
const REGISTRY = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS as string;
const TOKEN = process.env.NEXT_PUBLIC_STABLECOIN_ADDRESS as string;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const [payer] = await hre.ethers.getSigners();
  const registry = await hre.ethers.getContractAt("RecurRegistry", REGISTRY);
  const U = (n: number) => BigInt(Math.round(n * 1e6));
  const fmt = (v: bigint) => hre.ethers.formatUnits(v, 6);

  const overrides = async () => {
    const b = await hre.ethers.provider.getBlock("latest");
    const base = b?.baseFeePerGas ?? 1_000_000_000n;
    return { maxFeePerGas: base * 2n + 1_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n };
  };

  const period = await registry.MIN_PERIOD();
  const amount = U(1);
  const cap = U(5); // five payments' worth of runway

  console.log(`Creating a rule: 1 USDC every ${period}s, cap ${fmt(cap)}`);
  const to = hre.ethers.Wallet.createRandom().address;
  await (
    await registry.createRule(
      TOKEN, amount, period, cap,
      BigInt(Math.floor(Date.now() / 1000) + 86400),
      [{ recipient: to, bps: 10000 }],
      await overrides()
    )
  ).wait();
  const id = (await registry.nextRuleId()) - 1n;

  const lapse = Number(period) * 3 + 20;
  console.log(`\nLetting it lapse for ${lapse}s (~3 periods) with the keeper stopped…`);
  await sleep(lapse * 1000);

  const before = await registry.getRule(id);
  console.log(`Spent before the burst attempt: ${fmt(before.spent)} / ${fmt(cap)}`);
  console.log("\nAttempting back-to-back settlements:");

  let settled = 0;
  for (let i = 0; i < 5; i++) {
    try {
      await (await registry.execute(id, await overrides())).wait();
      settled++;
      const r = await registry.getRule(id);
      console.log(`  settled ${settled} — spent ${fmt(r.spent)} / ${fmt(cap)}`);
    } catch (e: any) {
      console.log(`  refused: ${(e.reason ?? e.shortMessage ?? "reverted")}`);
      break;
    }
  }

  const after = await registry.getRule(id);
  const now = BigInt(Math.floor(Date.now() / 1000));
  console.log(`\nSettled ${settled} payment(s) after a ~3 period lapse.`);
  console.log(`Next due in ${after.nextDueAt - now}s.`);

  const ok = settled === 1 && after.nextDueAt > now;
  console.log(
    ok
      ? "\nPASS — a lapse did not become a burst. Missed periods were skipped."
      : `\nFAIL — ${settled} payments settled back to back.`
  );
  if (!ok) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
