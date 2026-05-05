const { ethers } = require("hardhat");
const addresses   = require("../deployment-addresses.json");

async function main() {
    const [deployer] = await ethers.getSigners();

    const governor = await ethers.getContractAt("MyGovernor", addresses.MyGovernor);
    const box      = await ethers.getContractAt("Box",        addresses.Box);

    const calldata    = box.interface.encodeFunctionData("store", [42]);
    const description = "Store 42 in Box via governance";
    const descHash    = ethers.id(description);

    // ── QUEUE ──
    console.log("Queueing proposal...");
    const qTx = await governor.queue(
        [addresses.Box], [0], [calldata], descHash
    );
    await qTx.wait();
    console.log(" Queued! Tx:", qTx.hash);

    // ── Ждём timelock delay ──
    console.log("Waiting for timelock delay (2 min)...");
    await new Promise(r => setTimeout(r, 130_000)); // 130 сек

    // ── EXECUTE ──
    console.log("Executing proposal...");
    const eTx = await governor.execute(
        [addresses.Box], [0], [calldata], descHash
    );
    await eTx.wait();

    // ── VERIFY ──
    const value = await box.retrieve();
    console.log(" Box.retrieve() =", value.toString());
    console.log(value.toString() === "42" ? " SUCCESS!" : " Wrong value");
}

main().catch(console.error);