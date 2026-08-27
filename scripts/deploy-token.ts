import hre from "hardhat";
import * as fs from "fs";
import * as path from "path";

/** Deploys the stand-in stablecoin. Testnets only. */
async function main() {
  const net = hre.network.name;
  const [deployer] = await hre.ethers.getSigners();
  const provider = hre.ethers.provider;

  const before = await provider.getBalance(deployer.address);
  console.log(`Network : ${net}`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance : ${hre.ethers.formatEther(before)}`);

  const token = await (await hre.ethers.getContractFactory("TestToken")).deploy();
  await token.waitForDeployment();
  const address = await token.getAddress();
  const tx = token.deploymentTransaction();
  const receipt = tx ? await tx.wait() : null;

  const after = await provider.getBalance(deployer.address);
  console.log(`\nTestToken deployed to: ${address}`);
  console.log(`Gas used : ${receipt?.gasUsed ?? "?"}`);
  console.log(`Spent    : ${hre.ethers.formatEther(before - after)}`);
  console.log(`Remaining: ${hre.ethers.formatEther(after)}`);

  const file = path.join(process.cwd(), "deployments", `${net}.json`);
  const record = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file, "utf8"))
    : {};
  record.testToken = {
    address,
    symbol: "USDC",
    decimals: 6,
    txHash: tx?.hash ?? null,
  };
  fs.writeFileSync(file, JSON.stringify(record, null, 2) + "\n");

  console.log(`\nAdd to .env.local:\nNEXT_PUBLIC_STABLECOIN_ADDRESS=${address}`);
}

main().catch((e) => {
  console.error(`\nFailed: ${e.message ?? e}`);
  process.exitCode = 1;
});
