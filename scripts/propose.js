const { ethers } = require("hardhat");
const addresses   = require("../deployment-addresses.json");

async function main() {
    const [proposer] = await ethers.getSigners();

    const governor = await ethers.getContractAt("MyGovernor", addresses.MyGovernor);
    const box      = await ethers.getContractAt("Box",        addresses.Box);

    // Кодируем вызов Box.store(42)
    const calldata = box.interface.encodeFunctionData("store", [42]);

    const tx = await governor.propose(
        [addresses.Box],   // targets
        [0],               // values (ETH)
        [calldata],        // calldatas
        "Store 42 in Box via governance" // description
    );

    const receipt = await tx.wait();

    // Достаём proposalId из события
    const event      = receipt.logs.find(l => l.fragment?.name === "ProposalCreated");
    const proposalId = event.args.proposalId.toString();

    console.log("proposalId:", proposalId);
}

main().catch(console.error);