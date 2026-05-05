const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("MyGovernor", function () {
  let token, timelock, governor, feeSettings;
  let owner, team, treasury, community, liquidity, voter1, voter2;

  const MIN_DELAY = 2 * 24 * 60 * 60;

  async function mineBlocks(blocks) {
    await ethers.provider.send("hardhat_mine", [
      "0x" + blocks.toString(16),
    ]);
  }

  async function createProposal(targets, values, calldatas, description) {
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

    return { proposalId, descriptionHash };
  }

  beforeEach(async function () {
    [owner, team, treasury, community, liquidity, voter1, voter2] =
      await ethers.getSigners();

    const Token = await ethers.getContractFactory("GovernanceToken");
    token = await Token.deploy(
      team.address,
      treasury.address,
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

    const FeeSettings = await ethers.getContractFactory("FeeSettings");
    feeSettings = await FeeSettings.deploy(await timelock.getAddress());
    await feeSettings.waitForDeployment();

    const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();
    const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();
    const CANCELLER_ROLE = await timelock.CANCELLER_ROLE();
    const ADMIN_ROLE = await timelock.DEFAULT_ADMIN_ROLE();

    await timelock.grantRole(PROPOSER_ROLE, await governor.getAddress());
    await timelock.grantRole(EXECUTOR_ROLE, await governor.getAddress());
    await timelock.grantRole(CANCELLER_ROLE, await governor.getAddress());
    await timelock.revokeRole(ADMIN_ROLE, owner.address);

    await token.connect(team).delegate(team.address);
    await token.connect(community).delegate(voter1.address);

    await ethers.provider.send("evm_mine", []);
  });

  it("1. Governor is deployed correctly", async function () {
    expect(await governor.name()).to.equal("MyGovernor");
  });

  it("2. Voting delay is 1 day in blocks", async function () {
    expect(await governor.votingDelay()).to.equal(7200n);
  });

  it("3. Voting period is 1 week in blocks", async function () {
    expect(await governor.votingPeriod()).to.equal(50400n);
  });

  it("4. Proposal threshold is 1% of total supply", async function () {
    expect(await governor.proposalThreshold()).to.equal(
      ethers.parseEther("10000")
    );
  });

  it("5. Quorum is 4%", async function () {
    const blockNumber = await ethers.provider.getBlockNumber();
    const quorum = await governor.quorum(blockNumber - 1);

    expect(quorum).to.equal(ethers.parseEther("40000"));
  });

  it("6. Timelock min delay is 2 days", async function () {
    expect(await timelock.getMinDelay()).to.equal(BigInt(MIN_DELAY));
  });

  it("7. Governor has proposer role in timelock", async function () {
    const PROPOSER_ROLE = await timelock.PROPOSER_ROLE();

    expect(
      await timelock.hasRole(PROPOSER_ROLE, await governor.getAddress())
    ).to.be.true;
  });

  it("8. Governor has executor role in timelock", async function () {
    const EXECUTOR_ROLE = await timelock.EXECUTOR_ROLE();

    expect(
      await timelock.hasRole(EXECUTOR_ROLE, await governor.getAddress())
    ).to.be.true;
  });

  it("9. Team can create a proposal", async function () {
    const targets = [await token.getAddress()];
    const values = [0];
    const calldatas = [
      token.interface.encodeFunctionData("transfer", [
        voter2.address,
        ethers.parseEther("100"),
      ]),
    ];
    const description = "Transfer 100 tokens to voter2";

    const tx = await governor.connect(team).propose(
      targets,
      values,
      calldatas,
      description
    );

    const receipt = await tx.wait();
    expect(receipt.status).to.equal(1);
  });

  it("10. Proposal state is Pending after creation", async function () {
    const targets = [await token.getAddress()];
    const values = [0];
    const calldatas = [
      token.interface.encodeFunctionData("transfer", [
        voter2.address,
        ethers.parseEther("100"),
      ]),
    ];
    const description = "Pending proposal test";

    const { proposalId } = await createProposal(
      targets,
      values,
      calldatas,
      description
    );

    expect(await governor.state(proposalId)).to.equal(0);
  });

  it("11. Delegatee can vote on behalf of delegator", async function () {
    const targets = [await token.getAddress()];
    const values = [0];
    const calldatas = [
      token.interface.encodeFunctionData("transfer", [
        voter2.address,
        ethers.parseEther("100"),
      ]),
    ];
    const description = "Delegated vote test";

    const { proposalId } = await createProposal(
      targets,
      values,
      calldatas,
      description
    );

    await mineBlocks(7201);

    await governor.connect(voter1).castVote(proposalId, 1);

    expect(await governor.hasVoted(proposalId, voter1.address)).to.be.true;
  });

  it("12. Proposal fails when quorum is not met", async function () {
    const targets = [await token.getAddress()];
    const values = [0];
    const calldatas = [
      token.interface.encodeFunctionData("transfer", [
        voter2.address,
        ethers.parseEther("100"),
      ]),
    ];
    const description = "Failed proposal because quorum not met";

    const { proposalId } = await createProposal(
      targets,
      values,
      calldatas,
      description
    );

    await mineBlocks(7201);
    await mineBlocks(50401);

    expect(await governor.state(proposalId)).to.equal(3);
  });

  it("13. Full governance lifecycle: propose -> vote -> queue -> execute", async function () {
    await token
      .connect(treasury)
      .transfer(await timelock.getAddress(), ethers.parseEther("1000"));

    const targets = [await token.getAddress()];
    const values = [0];
    const calldatas = [
      token.interface.encodeFunctionData("transfer", [
        voter2.address,
        ethers.parseEther("100"),
      ]),
    ];
    const description = "Transfer 100 tokens to voter2 through governance";

    const { proposalId, descriptionHash } = await createProposal(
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

    expect(await token.balanceOf(voter2.address)).to.equal(
      ethers.parseEther("100")
    );
  });

  it("14. Governance can change parameter in another contract", async function () {
    const targets = [await feeSettings.getAddress()];
    const values = [0];
    const calldatas = [
      feeSettings.interface.encodeFunctionData("setFeePercentage", [5]),
    ];
    const description = "Change fee percentage to 5";

    const { proposalId, descriptionHash } = await createProposal(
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

    expect(await feeSettings.feePercentage()).to.equal(5);
  });
});