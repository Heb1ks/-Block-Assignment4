const { ethers } = require("hardhat");
const addresses   = require("../deployment-addresses.json");

async function main() {
    const governor = await ethers.getContractAt("MyGovernor", addresses.MyGovernor);
    const box      = await ethers.getContractAt("Box",        addresses.Box);

    const calldata  = box.interface.encodeFunctionData("store", [42]);
    const descHash  = ethers.id("Store 42 in Box via governance");

    console.log("Executing...");
    const tx = await governor.execute(
        [addresses.Box], [0], [calldata], descHash
    );
    await tx.wait();
    console.log(" Executed! Tx:", tx.hash);

    const value = await box.retrieve();
    console.log("Box.retrieve() =", value.toString());
    console.log(value.toString() === "42" ? " SUCCESS!" : " Wrong value");
}

main().catch(console.error);