// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/**
 * A stand-in stablecoin for testnet runs. Anyone may mint from the faucet,
 * which is exactly why this must never be deployed to a real network.
 */
contract TestToken is ERC20 {
    uint256 public constant FAUCET_AMOUNT = 10_000 * 10 ** 6;

    constructor() ERC20("Recur Test USDC", "USDC") {
        _mint(msg.sender, 1_000_000 * 10 ** 6);
    }

    function decimals() public pure override returns (uint8) {
        return 6;
    }

    /// Mints a fixed amount to the caller so a demo wallet can fund itself.
    function faucet() external {
        _mint(msg.sender, FAUCET_AMOUNT);
    }
}
