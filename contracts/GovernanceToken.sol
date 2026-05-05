// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Votes.sol";
import "@openzeppelin/contracts/token/ERC20/extensions/ERC20Permit.sol";

contract GovernanceToken is ERC20Votes, ERC20Permit {
    uint256 public constant TOTAL_SUPPLY = 1_000_000 * 10 ** 18;

    constructor(
        address team,
        address treasury,
        address community,
        address liquidity
    ) ERC20("GovernanceToken", "GOV") ERC20Permit("GovernanceToken") {
        // 40% team (vested)
        _mint(team, (TOTAL_SUPPLY * 40) / 100);
        // 30% treasury
        _mint(treasury, (TOTAL_SUPPLY * 30) / 100);
        // 20% community airdrop
        _mint(community, (TOTAL_SUPPLY * 20) / 100);
        // 10% liquidity
        _mint(liquidity, (TOTAL_SUPPLY * 10) / 100);
    }

    function _update(address from, address to, uint256 amount)
        internal
        override(ERC20, ERC20Votes)
    {
        super._update(from, to, amount);
    }

    function nonces(address owner)
        public
        view
        override(ERC20Permit, Nonces)
        returns (uint256)
    {
        return super.nonces(owner);
    }
}