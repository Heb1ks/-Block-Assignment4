// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract TokenVesting {
    IERC20 public token;
    address public beneficiary;
    uint256 public start;
    uint256 public duration = 365 days;
    uint256 public released;

    constructor(address _token, address _beneficiary) {
        token = IERC20(_token);
        beneficiary = _beneficiary;
        start = block.timestamp;
    }

    function release() external {
        uint256 vested = vestedAmount();
        uint256 releasable = vested - released;
        require(releasable > 0, "Nothing to release");
        released += releasable;
        token.transfer(beneficiary, releasable);
    }

    function vestedAmount() public view returns (uint256) {
        uint256 balance = token.balanceOf(address(this)) + released;
        if (block.timestamp >= start + duration) {
            return balance;
        }
        return (balance * (block.timestamp - start)) / duration;
    }
}