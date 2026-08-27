import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const net = hre.network.name;
  const signers = await hre.ethers.getSigners();

  if (signers.length === 0) {
    throw new Error(
      `No account is configured for network "${net}". Set DEPLOYER_PRIVATE_KEY ` +
        `in .env.local to a funded 32-byte key (0x + 64 hex characters).`
    );
  }

  const deployer = signers[0];
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  const chain = await hre.ethers.provider.getNetwork();

  console.log(`Network   : ${net} (chainId ${chain.chainId})`);
  console.log(`Deployer  : ${deployer.address}`);
  console.log(`Balance   : ${hre.ethers.formatEther(balance)} ETH`);

  if (balance === 0n) {
    throw new Error(
      "The deployer has no balance. Fund it from the network's faucet before deploying."
    );
  }

  // Mainnet keeps a one-day floor; a testnet may go shorter so recurrence
  // can actually be observed. Same code either way.
  const minPeriod = BigInt(process.env.MIN_PERIOD_SECONDS || 86400);
  console.log(`Min period: ${minPeriod}s`);

  console.log("\nDeploying RecurRegistry…");
  const factory = await hre.ethers.getContractFactory("RecurRegistry");
  const registry = await factory.deploy(minPeriod);
  await registry.waitForDeployment();

  const address = await registry.getAddress();
  const tx = registry.deploymentTransaction();

  const deployment = {
    contract: "RecurRegistry",
    address,
    network: net,
    chainId: Number(chain.chainId),
    deployer: deployer.address,
    minPeriodSeconds: Number(minPeriod),
    txHash: tx?.hash ?? null,
    blockNumber: await hre.ethers.provider.getBlockNumber(),
    timestamp: new Date().toISOString(),
  };

  // Keep a record per network, so a deploy is never just terminal scrollback.
  const dir = path.join(process.cwd(), "deployments");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, `${net}.json`),
    JSON.stringify(deployment, null, 2) + "\n"
  );

  console.log("\nDeployed.");
  console.log(JSON.stringify(deployment, null, 2));
  console.log(`\nRecord written to deployments/${net}.json`);
  console.log(`\nAdd to .env.local:\nNEXT_PUBLIC_CONTRACT_ADDRESS=${address}`);
}

main().catch((error) => {
  console.error(`\nDeployment failed: ${error.message ?? error}`);
  process.exitCode = 1;
});
