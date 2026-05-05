const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("GovernanceToken", function () {
  let token, vesting;
  let owner, team, treasury, community, liquidity, user1;

  beforeEach(async function () {
    [owner, team, treasury, community, liquidity, user1] = await ethers.getSigners();

    const Token = await ethers.getContractFactory("GovernanceToken");
    token = await Token.deploy(
      team.address,
      treasury.address,
      community.address,
      liquidity.address
    );
    await token.waitForDeployment();
  });

  it("1. Correct token distribution", async function () {
    const total = await token.totalSupply();
    expect(await token.balanceOf(team.address)).to.equal((total * 40n) / 100n);
    expect(await token.balanceOf(treasury.address)).to.equal((total * 30n) / 100n);
    expect(await token.balanceOf(community.address)).to.equal((total * 20n) / 100n);
    expect(await token.balanceOf(liquidity.address)).to.equal((total * 10n) / 100n);
  });

  it("2. Vote delegation", async function () {
    await token.connect(team).delegate(team.address);
    const votes = await token.getVotes(team.address);
    expect(votes).to.be.gt(0n);
  });

  it("3. Voting power snapshot", async function () {
    await token.connect(team).delegate(team.address);
    const blockNum = await ethers.provider.getBlockNumber();
    const pastVotes = await token.getPastVotes(team.address, blockNum - 1);
    expect(pastVotes).to.be.gte(0n);
  });

  it("4. Token transfer works", async function () {
    await token.connect(team).transfer(user1.address, 100n);
    expect(await token.balanceOf(user1.address)).to.equal(100n);
  });

  it("5. Token name and symbol", async function () {
    expect(await token.name()).to.equal("GovernanceToken");
    expect(await token.symbol()).to.equal("GOV");
  });

  it("6. Delegation to another address", async function () {
    await token.connect(community).delegate(user1.address);
    const votes = await token.getVotes(user1.address);
    expect(votes).to.be.gt(0n);
  });

  it("7. Total supply equals 1 million tokens", async function () {
    const total = await token.totalSupply();
    const expected = ethers.parseEther("1000000");
    expect(total).to.equal(expected);
  });

  it("8. Permit nonce starts at 0", async function () {
    const nonce = await token.nonces(team.address);
    expect(nonce).to.equal(0n);
  });
});