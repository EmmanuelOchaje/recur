// Teaches TypeScript that the hardhat-ethers plugin puts `ethers` on the
// Hardhat runtime environment. Without this the scripts run correctly but
// every `hre.ethers` is a type error.
import "@nomicfoundation/hardhat-ethers/internal/type-extensions";
