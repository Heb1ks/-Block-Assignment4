const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Task 3: Treasury and Box", function () {
  let token, timelock, governor, treasuryContract, box;
  let owner, team, treasuryWallet, community, liquidity, voter1, voter2;

  const MIN_DELAY = 2 * 24 * 60 * 60;

  async function mineBlocks(blocks) {
    await ethers.provider.send("hardhat_mine", [
      "0x" + blocks.toString(16),
    ]);
  }

  async function runGovernanceProposal(targets, values, calldatas, description) {
    const descriptionHash = ethers.id(description);

    const proposalId = await governor.hashProposal(
      targets,
      values,
      calldatas,
      descriptionHash
    );

    await governor.connect(team).propose(
      targets,
      values,
      calldatas,
      description
    );

    await mineBlocks(7201);

    await governor.connect(team).castVote(proposalId, 1);

    await mineBlocks(50401);

    await governor.queue(targets, values, calldatas, descriptionHash);

    await ethers.provider.send("evm_increaseTime", [MIN_DELAY + 1]);
    await ethers.provider.send("evm_mine", []);

    await governor.execute(targets, values, calldatas, descriptionHash);

    return proposalId;
  }

  beforeEach(async function () {
    [owner, team, treasuryWallet, community, liquidity, voter1, voter2] =
      await ethers.getSigners();

    const Token = await ethers.getContractFactory("GovernanceToken");
    token = await Token.deploy(
      team.address,
      treasuryWallet.address,
      community.address,
      liquidity.address
    );
    await token.waitForDeployment();

    const Timelock = await ethers.getContractFactory("MyTimelockController");
    timelock = await Timelock.deploy(
      MIN_DELAY,
      [],
      [],
      owner.address
    );
    await timelock.waitForDeployment();

    const Governor = await ethers.getContractFactory("MyGovernor");
    governor = await Governor.deploy(
      await token.getAddress(),
      await timelock.getAddress()
    );
    await governor.waitForDeployment();

    const Treasury = await ethers.getContractFactory("Treasury");
    treasuryContract = await Treasury.deploy(await timelock.getAddress());
    await treasuryContract.waitForDeployment();

    const Box = await ethers.getContractFactory("Box");
    box = await Box.deploy(await timelock.getAddress());
    await box.waitForDeployment();

    const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
    const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();
    const CANCELLER_ROLE = await timelock.CANCELLER_ROLE();
    const ADMIN_ROLE = await timelock.DEFAULT_ADMIN_ROLE();

    await timelock.grantRole(PROPOSER_ROLE, await governor.getAddress());
    await timelock.grantRole(EXECUTOR_ROLE, await governor.getAddress());
    await timelock.grantRole(CANCELLER_ROLE, await governor.getAddress());
    await timelock.revokeRole(ADMIN_ROLE, owner.address);

    await token.connect(team).delegate(team.address);

    await ethers.provider.send("evm_mine", []);

    await token
      .connect(treasuryWallet)
      .transfer(await treasuryContract.getAddress(), ethers.parseEther("1000"));

    await owner.sendTransaction({
      to: await treasuryContract.getAddress(),
      value: ethers.parseEther("1"),
    });
  });

  it("1. Treasury holds ERC20 tokens and ETH", async function () {
    expect(
      await token.balanceOf(await treasuryContract.getAddress())
    ).to.equal(ethers.parseEther("1000"));

    expect(
      await ethers.provider.getBalance(await treasuryContract.getAddress())
    ).to.equal(ethers.parseEther("1"));
  });

  it("2. Only Timelock can control Treasury and Box", async function () {
    await expect(
      treasuryContract.connect(owner).setFeePercentage(5)
    ).to.be.reverted;

    await expect(
      treasuryContract.connect(owner).transferToken(
        await token.getAddress(),
        voter2.address,
        ethers.parseEther("100")
      )
    ).to.be.reverted;

    await expect(
      box.connect(owner).store(42)
    ).to.be.reverted;
  });

  it("3. Governance can transfer tokens from Treasury", async function () {
    const targets = [await treasuryContract.getAddress()];
    const values = [0];
    const calldatas = [
      treasuryContract.interface.encodeFunctionData("transferToken", [
        await token.getAddress(),
        voter2.address,
        ethers.parseEther("100"),
      ]),
    ];

    await runGovernanceProposal(
      targets,
      values,
      calldatas,
      "Transfer 100 tokens from Treasury to voter2"
    );

    expect(await token.balanceOf(voter2.address)).to.equal(
      ethers.parseEther("100")
    );
  });

  it("4. Governance can change Treasury fee parameter", async function () {
    const targets = [await treasuryContract.getAddress()];
    const values = [0];
    const calldatas = [
      treasuryContract.interface.encodeFunctionData("setFeePercentage", [10]),
    ];

    await runGovernanceProposal(
      targets,
      values,
      calldatas,
      "Change Treasury fee percentage to 10"
    );

    expect(await treasuryContract.feePercentage()).to.equal(10);
  });

  it("5. Governance can call Box.store(42)", async function () {
    const targets = [await box.getAddress()];
    const values = [0];
    const calldatas = [
      box.interface.encodeFunctionData("store", [42]),
    ];

    await runGovernanceProposal(
      targets,
      values,
      calldatas,
      "Call Box store 42 through governance"
    );

    expect(await box.retrieve()).to.equal(42);
  });
});