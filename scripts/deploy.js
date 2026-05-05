// SPDX-License-Identifier: MIT
// deploy.js — Deploys the full DAO stack in correct order
// Usage: npx hardhat run scripts/deploy.js --network <network>

const hre = require("hardhat");
const { ethers } = hre;

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("=".repeat(60));
  console.log("DAO Deployment Script");
  console.log("=".repeat(60));
  console.log(`Deployer:  ${deployer.address}`);
  console.log(`Network:   ${hre.network.name}`);
  console.log(`Balance:   ${ethers.formatEther(await ethers.provider.getBalance(deployer.address))} ETH`);
  console.log("=".repeat(60));

  // ── STEP 1: GovernanceToken ──────────────────────────────────
  console.log("\n[1/7] Deploying GovernanceToken...");
  const teamAddress       = deployer.address;
  const treasuryRecipient = deployer.address;
  const communityAddress  = deployer.address;
  const liquidityAddress  = deployer.address;

  const GovernanceToken = await ethers.getContractFactory("GovernanceToken");
  const token = await GovernanceToken.deploy(
      teamAddress, treasuryRecipient, communityAddress, liquidityAddress
  );
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log(`  GovernanceToken deployed → ${tokenAddress}`);
  console.log(`  Total supply: ${ethers.formatEther(await token.totalSupply())} GOV`);

  // ── STEP 2: TimelockController (2-day delay) ─────────────────
  console.log("\n[2/7] Deploying MyTimelockController...");
  const MIN_DELAY = 2 * 24 * 60 * 60;
  const TimelockController = await ethers.getContractFactory("MyTimelockController");
  const timelock = await TimelockController.deploy(
      MIN_DELAY, [], [], deployer.address
  );
  await timelock.waitForDeployment();
  const timelockAddress = await timelock.getAddress();
  console.log(`  TimelockController deployed → ${timelockAddress}`);

  // ── STEP 3: MyGovernor ───────────────────────────────────────
  console.log("\n[3/7] Deploying MyGovernor...");
  const MyGovernor = await ethers.getContractFactory("MyGovernor");
  const governor = await MyGovernor.deploy(tokenAddress, timelockAddress);
  await governor.waitForDeployment();
  const governorAddress = await governor.getAddress();
  console.log(`  MyGovernor deployed → ${governorAddress}`);

  // ── STEP 4: Configure Timelock roles ─────────────────────────
  console.log("\n[4/7] Configuring Timelock roles...");
  const PROPOSER_ROLE  = await timelock.PROPOSER_ROLE();
  const EXECUTOR_ROLE  = await timelock.EXECUTOR_ROLE();
  const CANCELLER_ROLE = await timelock.CANCELLER_ROLE();
  const ADMIN_ROLE     = await timelock.DEFAULT_ADMIN_ROLE();

  let tx = await timelock.grantRole(PROPOSER_ROLE, governorAddress);
  await tx.wait();
  console.log(`   PROPOSER_ROLE  -> Governor`);

  tx = await timelock.grantRole(CANCELLER_ROLE, governorAddress);
  await tx.wait();
  console.log(`   CANCELLER_ROLE -> Governor`);

  tx = await timelock.grantRole(EXECUTOR_ROLE, ethers.ZeroAddress);
  await tx.wait();
  console.log(`   EXECUTOR_ROLE  -> address(0) [open execution]`);

  tx = await timelock.revokeRole(ADMIN_ROLE, deployer.address);
  await tx.wait();
  console.log(`   DEFAULT_ADMIN_ROLE revoked from deployer`);

  // ── STEP 5: Treasury ─────────────────────────────────────────
  console.log("\n[5/7] Deploying Treasury...");
  const Treasury = await ethers.getContractFactory("Treasury");
  const treasury = await Treasury.deploy(timelockAddress);
  await treasury.waitForDeployment();
  const treasuryAddress = await treasury.getAddress();
  console.log(`  Treasury deployed → ${treasuryAddress}`);

  // ── STEP 6: Box ──────────────────────────────────────────────
  console.log("\n[6/7] Deploying Box...");
  const Box = await ethers.getContractFactory("Box");
  const box = await Box.deploy(timelockAddress);
  await box.waitForDeployment();
  const boxAddress = await box.getAddress();
  console.log(`  Box deployed → ${boxAddress}`);

  // ── STEP 7: FeeSettings ──────────────────────────────────────
  console.log("\n[7/7] Deploying FeeSettings...");
  const FeeSettings = await ethers.getContractFactory("FeeSettings");
  const feeSettings = await FeeSettings.deploy(timelockAddress);
  await feeSettings.waitForDeployment();
  const feeSettingsAddress = await feeSettings.getAddress();
  console.log(`  FeeSettings deployed → ${feeSettingsAddress}`);

  // ── POST-DEPLOYMENT VERIFICATION ─────────────────────────────
  console.log("\n" + "=".repeat(60));
  console.log("POST-DEPLOYMENT VERIFICATION");
  console.log("=".repeat(60));
  const checks = [
    ["Governor has PROPOSER_ROLE",       await timelock.hasRole(PROPOSER_ROLE, governorAddress)],
    ["address(0) has EXECUTOR_ROLE",     await timelock.hasRole(EXECUTOR_ROLE, ethers.ZeroAddress)],
    ["Deployer admin role revoked",      !(await timelock.hasRole(ADMIN_ROLE, deployer.address))],
    ["Treasury owned by Timelock",       (await treasury.owner()) === timelockAddress],
    ["Box owned by Timelock",            (await box.owner()) === timelockAddress],
    ["FeeSettings owned by Timelock",    (await feeSettings.owner()) === timelockAddress],
    ["Timelock delay = 2 days",          (await timelock.getMinDelay()).toString() === MIN_DELAY.toString()],
    ["Governor quorum = 4%",             (await governor.quorumNumerator()).toString() === "4"],
  ];
  for (const [label, ok] of checks) {
    console.log(`  [${ok ? "ok" : "x"}] ${label}`);
  }

  // ── SUMMARY ──────────────────────────────────────────────────
  const summary = {
    network:             hre.network.name,
    deployedAt:          new Date().toISOString(),
    deployer:            deployer.address,
    GovernanceToken:     tokenAddress,
    TimelockController:  timelockAddress,
    MyGovernor:          governorAddress,
    Treasury:            treasuryAddress,
    Box:                 boxAddress,
    FeeSettings:         feeSettingsAddress,
  };

  console.log("\n" + "=".repeat(60));
  console.log("DEPLOYMENT SUMMARY");
  console.log("=".repeat(60));
  console.log(JSON.stringify(summary, null, 2));

  const fs = require("fs");
  fs.writeFileSync("deployment-addresses.json", JSON.stringify(summary, null, 2));
  console.log("\n Saved to deployment-addresses.json");

  if (hre.network.name !== "hardhat" && hre.network.name !== "localhost") {
    console.log("\n── Etherscan Verification Commands ──");
    console.log(`npx hardhat verify --network ${hre.network.name} ${tokenAddress} "${teamAddress}" "${treasuryRecipient}" "${communityAddress}" "${liquidityAddress}"`);
    console.log(`npx hardhat verify --network ${hre.network.name} ${timelockAddress} ${MIN_DELAY} "[]" "[]" "${deployer.address}"`);
    console.log(`npx hardhat verify --network ${hre.network.name} ${governorAddress} "${tokenAddress}" "${timelockAddress}"`);
    console.log(`npx hardhat verify --network ${hre.network.name} ${treasuryAddress} "${timelockAddress}"`);
    console.log(`npx hardhat verify --network ${hre.network.name} ${boxAddress} "${timelockAddress}"`);
    console.log(`npx hardhat verify --network ${hre.network.name} ${feeSettingsAddress} "${timelockAddress}"`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});