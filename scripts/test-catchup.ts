import hre from "hardhat";

/**
 * Reproduces the catch-up burst.
 *
 * A daily rule is left unsettled for ten days — a keeper outage. Because
 * execute() advances nextDueAt by exactly one period per call, the rule is
 * then ten periods behind, and ten payments can be settled back to back in
 * the same minute. The cap still bounds the total, but the cadence the payer
 * signed up to is not honoured.
 *
 * Run against a local chain: npx hardhat run scripts/test-catchup.ts --network localhost
 */
async function main() {
  const [payer, recipient] = await hre.ethers.getSigners();
  const U = (n: number) => BigInt(n) * 10n ** 6n;

  const token = await (await hre.ethers.getContractFactory("TestToken")).deploy();
  await token.waitForDeployment();
  const registry = await (
    await hre.ethers.getContractFactory("RecurRegistry")
  ).deploy(86400);
  await registry.waitForDeployment();

  await (await token.approve(await registry.getAddress(), U(1_000_000))).wait();

  const DAY = 86400;
  const amount = U(100);
  const cap = U(1000); // ten payments' worth

  await (
    await registry.createRule(
      await token.getAddress(),
      amount,
      DAY,
      cap,
      BigInt(Math.floor(Date.now() / 1000) + DAY * 365),
      [{ recipient: recipient.address, bps: 10000 }]
    )
  ).wait();

  console.log("Rule: 100 USDC daily, cap 1000 (ten payments)");
  console.log("Settling the first payment normally…");
  await (await registry.execute(0)).wait();

  console.log("\nNow simulating a ten-day keeper outage…");
  await hre.ethers.provider.send("evm_increaseTime", [DAY * 10]);
  await hre.ethers.provider.send("evm_mine", []);

  const before = await hre.ethers.provider.getBlock("latest");
  console.log(
    `Ten days pass with nobody settling. Attempting back-to-back executions:\n`
  );

  let settled = 0;
  for (let i = 0; i < 20; i++) {
    try {
      await (await registry.execute(0)).wait();
      settled++;
      const rule = await registry.getRule(0);
      console.log(
        `  payment ${settled} settled — spent ${hre.ethers.formatUnits(
          rule.spent,
          6
        )} / ${hre.ethers.formatUnits(rule.totalCap, 6)}`
      );
    } catch {
      break;
    }
  }

  const after = await hre.ethers.provider.getBlock("latest");
  const seconds = (after?.timestamp ?? 0) - (before?.timestamp ?? 0);
  const balance = await token.balanceOf(recipient.address);

  console.log(`\n${settled} payments settled within ${seconds} seconds.`);
  console.log(`Recipient received ${hre.ethers.formatUnits(balance, 6)} USDC.`);

  if (settled > 1) {
    console.log(
      `\nBURST REPRODUCED: a daily rule paid ${settled} times in under a minute.`
    );
    console.log(
      "A ten-day lapse became a lump sum, which is not the cadence the payer signed."
    );
  } else {
    console.log(
      "\nNo burst: the rule settled once and its next payment is in the future."
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
