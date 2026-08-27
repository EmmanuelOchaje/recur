// Emits the frontend ABI from the compiled artifact, so the two can never
// drift. Run after any change to the contract.
const fs = require("fs");
const art = JSON.parse(
  fs.readFileSync(
    "hardhat/artifacts/contracts/RecurRegistry.sol/RecurRegistry.json",
    "utf8"
  )
);
fs.writeFileSync(
  "src/lib/registry-abi.ts",
  "// GENERATED from hardhat/artifacts — do not edit by hand.\n" +
    "// Regenerate with: npm run abi\n\n" +
    "export const RECUR_REGISTRY_ABI = " +
    JSON.stringify(art.abi, null, 2) +
    " as const;\n"
);
console.log("src/lib/registry-abi.ts updated");
