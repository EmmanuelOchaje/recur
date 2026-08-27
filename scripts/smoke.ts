import hre from "hardhat";

/**
 * Exercises the contract end to end on a local chain: mint a test token,
 * create a split rule, execute it, and check every balance moved by exactly
 * the right amount. Run before any testnet deploy.
 */
async function main() {
  const [payer, ada, bello, chidi] = await hre.ethers.getSigners();
  const U = (n: number) => BigInt(n) * 10n ** 6n; // 6-decimal token

  console.log("Deploying test token and registry…");
  const token = await (await hre.ethers.getContractFactory("TestToken")).deploy();
  await token.waitForDeployment();
  const registry = await (
    await hre.ethers.getContractFactory("RecurRegistry")
  ).deploy(86400);
  await registry.waitForDeployment();

  // The registry pulls from the payer, so it must be approved first.
  await (await token.approve(await registry.getAddress(), U(1_000_000))).wait();

  const amountPerPeriod = U(500);
  const totalCap = U(1500); // exactly three payments
  const period = 86400n; // daily
  const expiresAt = BigInt(Math.floor(Date.now() / 1000) + 86400 * 365);

  const splits = [
    { recipient: ada.address, bps: 5000 },
    { recipient: bello.address, bps: 3000 },
    { recipient: chidi.address, bps: 2000 },
  ];

  console.log("Creating rule: 500 USDC daily, split 50/30/20, cap 1500…");
  const created = await registry.createRule(
    await token.getAddress(),
    amountPerPeriod,
    period,
    totalCap,
    expiresAt,
    splits
  );
  await created.wait();

  const ruleId = 0n;
  let failures = 0;
  const check = (label: string, actual: bigint, expected: bigint) => {
    const ok = actual === expected;
    if (!ok) failures++;
    console.log(
      `  ${ok ? "PASS" : "FAIL"}  ${label}: ${actual}${ok ? "" : ` (expected ${expected})`}`
    );
  };

  // --- Payment 1 -----------------------------------------------------
  console.log("\nExecuting payment 1…");
  await (await registry.execute(ruleId)).wait();
  check("Ada balance", await token.balanceOf(ada.address), U(250));
  check("Bello balance", await token.balanceOf(bello.address), U(150));
  check("Chidi balance", await token.balanceOf(chidi.address), U(100));

  // --- Due-date enforcement ------------------------------------------
  console.log("\nA second execution before the next due date must revert…");
  try {
    await (await registry.execute(ruleId)).wait();
    console.log("  FAIL  it was allowed");
    failures++;
  } catch {
    console.log("  PASS  rejected as not due");
  }

  // --- Payments 2 and 3 ----------------------------------------------
  for (const n of [2, 3]) {
    await hre.ethers.provider.send("evm_increaseTime", [86400]);
    await hre.ethers.provider.send("evm_mine", []);
    console.log(`\nExecuting payment ${n}…`);
    await (await registry.execute(ruleId)).wait();
  }

  check("Ada total", await token.balanceOf(ada.address), U(750));
  check("Bello total", await token.balanceOf(bello.address), U(450));
  check("Chidi total", await token.balanceOf(chidi.address), U(300));

  // --- The cap must close the rule -----------------------------------
  const rule = await registry.getRule(ruleId);
  check("Spent", rule.spent, totalCap);
  console.log(
    `  ${rule.active === false ? "PASS" : "FAIL"}  Rule deactivated at cap: ${!rule.active}`
  );
  if (rule.active) failures++;

  console.log("\nA fourth execution past the cap must revert…");
  await hre.ethers.provider.send("evm_increaseTime", [86400]);
  await hre.ethers.provider.send("evm_mine", []);
  try {
    await (await registry.execute(ruleId)).wait();
    console.log("  FAIL  it was allowed past the cap");
    failures++;
  } catch {
    console.log("  PASS  rejected as inactive");
  }

  console.log(
    failures === 0
      ? "\nAll checks passed. The contract behaves as the UI promises."
      : `\n${failures} check(s) FAILED.`
  );
  if (failures > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
