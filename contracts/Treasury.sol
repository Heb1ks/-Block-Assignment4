// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

contract Treasury is Ownable {
    uint256 public feePercentage;

    constructor(address initialOwner) Ownable(initialOwner) {}

    receive() external payable {}

    function transferETH(address payable to, uint256 amount) external onlyOwner {
        require(address(this).balance >= amount, "Not enough ETH");
        to.transfer(amount);
    }

    function transferToken(
        address token,
        address to,
        uint256 amount
    ) external onlyOwner {
        IERC20(token).transfer(to, amount);
    }

    function setFeePercentage(uint256 newFee) external onlyOwner {
        require(newFee <= 100, "Fee too high");
        feePercentage = newFee;
    }
}