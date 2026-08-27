import { HardhatUserConfig } from "hardhat/config";
// Only the ethers plugin is needed to compile and deploy. The full toolbox
// pulls in the test, gas-report and coverage stack we don't use here.
import "@nomicfoundation/hardhat-ethers";
import * as dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200,
      },
    },
  },
  networks: {
    hsk: {
      url: process.env.HSK_RPC_URL || "",
      // Only a real 32-byte key is passed through. A placeholder would make
      // Hardhat reject the whole config, blocking even `compile`.
      accounts: /^0x[0-9a-fA-F]{64}$/.test(process.env.DEPLOYER_PRIVATE_KEY ?? "")
        ? [process.env.DEPLOYER_PRIVATE_KEY as string]
        : [],
    },
    localhost: {
      url: "http://127.0.0.1:8545",
    },
  },
  paths: {
    sources: "./contracts",
    tests: "./test",
    cache: "./hardhat/cache",
    artifacts: "./hardhat/artifacts",
  },
};

export default config;
