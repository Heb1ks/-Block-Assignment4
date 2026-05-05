// ════════════════════════════════════════════════════════════════
//  CONFIG — вставь адреса после запуска deploy.js
// ════════════════════════════════════════════════════════════════
const CONFIG = {
    GOV_TOKEN: "0xa637114570D40E35d40d44fa171093f9E1B1e34e",
    GOVERNOR:  "0xAB2b511b15B3410162043B2F60165EABC43002fD",
    TIMELOCK:  "0x607C5FB1538D41cA7CcC2A91e1C52d60115c33ae",
};

// ════════════════════════════════════════════════════════════════
//  NETWORK — контракты задеплоены на Sepolia
// ════════════════════════════════════════════════════════════════
const REQUIRED_CHAIN_ID = 11155111; // Sepolia
const SEPOLIA_PARAMS = {
    chainId:         "0xaa36a7",
    chainName:       "Sepolia Testnet",
    nativeCurrency:  { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
    rpcUrls:         ["https://rpc.sepolia.org"],
    blockExplorerUrls: ["https://sepolia.etherscan.io"],
};

// ════════════════════════════════════════════════════════════════
//  ABIs
// ════════════════════════════════════════════════════════════════
const TOKEN_ABI = [
    "function balanceOf(address) view returns (uint256)",
    "function getVotes(address) view returns (uint256)",
    "function delegates(address) view returns (address)",
    "function delegate(address delegatee)",
    "function symbol() view returns (string)",
];

const GOVERNOR_ABI = [
    "function state(uint256 proposalId) view returns (uint8)",
    "function proposalVotes(uint256 proposalId) view returns (uint256 againstVotes, uint256 forVotes, uint256 abstainVotes)",
    "function proposalDeadline(uint256 proposalId) view returns (uint256)",
    "function proposalSnapshot(uint256 proposalId) view returns (uint256)",
    "function castVote(uint256 proposalId, uint8 support) returns (uint256)",
    "function hasVoted(uint256 proposalId, address account) view returns (bool)",
];

// ════════════════════════════════════════════════════════════════
//  State
// ════════════════════════════════════════════════════════════════
let provider, signer, walletAddress;
let tokenContract, governorContract;
let trackedProposals = JSON.parse(localStorage.getItem("dao_proposals") || "[]");

const STATE_LABELS = [
    "Pending",    // 0
    "Active",     // 1
    "Canceled",   // 2
    "Defeated",   // 3
    "Succeeded",  // 4
    "Queued",     // 5
    "Expired",    // 6
    "Executed",   // 7
];

// ════════════════════════════════════════════════════════════════
//  Logging
// ════════════════════════════════════════════════════════════════
function log(msg, type = "info") {
    const box = document.getElementById("logBox");
    const ts  = new Date().toLocaleTimeString();
    const line = document.createElement("div");
    line.innerHTML = `<span class="log-ts">[${ts}]</span> <span class="log-${type}">${msg}</span>`;
    box.appendChild(line);
    box.scrollTop = box.scrollHeight;
}

// ════════════════════════════════════════════════════════════════
//  Wallet connection
// ════════════════════════════════════════════════════════════════
async function ensureCorrectNetwork() {
    const { chainId } = await provider.getNetwork();
    if (Number(chainId) === REQUIRED_CHAIN_ID) return true;

    log(`Wrong network (chainId=${chainId}). Switching to Sepolia…`, "err");
    try {
        await provider.send("wallet_switchEthereumChain", [
            { chainId: SEPOLIA_PARAMS.chainId }
        ]);
    } catch (switchErr) {
        // 4902 = chain not added yet in MetaMask
        if (switchErr.code === 4902 || switchErr?.error?.code === 4902) {
            try {
                await provider.send("wallet_addEthereumChain", [SEPOLIA_PARAMS]);
            } catch (addErr) {
                throw new Error("Please switch to Sepolia Testnet manually in MetaMask.");
            }
        } else {
            throw new Error("Please switch to Sepolia Testnet manually in MetaMask.");
        }
    }

    // После переключения нужно пересоздать provider, т.к. сеть изменилась
    provider = new ethers.BrowserProvider(window.ethereum);
    const { chainId: newChainId } = await provider.getNetwork();
    if (Number(newChainId) !== REQUIRED_CHAIN_ID) {
        throw new Error("Failed to switch to Sepolia. Please do it manually.");
    }
    return true;
}

async function connectWallet() {
    if (!window.ethereum) {
        document.getElementById("overlayErr").textContent = "MetaMask not found. Please install it.";
        return log("MetaMask not found.", "err");
    }

    try {
        provider = new ethers.BrowserProvider(window.ethereum);
        await provider.send("eth_requestAccounts", []);

        // ── Проверяем и при необходимости переключаем сеть ──
        await ensureCorrectNetwork();

        signer        = await provider.getSigner();
        walletAddress = await signer.getAddress();

        tokenContract    = new ethers.Contract(CONFIG.GOV_TOKEN, TOKEN_ABI, signer);
        governorContract = new ethers.Contract(CONFIG.GOVERNOR, GOVERNOR_ABI, signer);

        document.getElementById("overlay").classList.add("hidden");

        const btn = document.getElementById("connectBtn");
        btn.textContent = shortAddr(walletAddress);
        btn.classList.add("connected");

        log(`Wallet connected: ${walletAddress}`, "ok");

        await refreshWalletInfo();
        await loadProposals();

        window.ethereum.on("accountsChanged", () => location.reload());
        window.ethereum.on("chainChanged",    () => location.reload());

    } catch (e) {
        log("Connection failed: " + e.message, "err");
        document.getElementById("overlayErr").textContent = e.message;
    }
}

// ════════════════════════════════════════════════════════════════
//  Wallet info
// ════════════════════════════════════════════════════════════════
async function refreshWalletInfo() {
    try {
        const [balance, power, delegatee] = await Promise.all([
            tokenContract.balanceOf(walletAddress),
            tokenContract.getVotes(walletAddress),
            tokenContract.delegates(walletAddress),
        ]);

        document.getElementById("statBalance").textContent     = fmtToken(balance) + " GOV";
        document.getElementById("statVotingPower").textContent = fmtToken(power)   + " GOV";

        const isSelf = delegatee.toLowerCase() === walletAddress.toLowerCase();
        document.getElementById("statDelegate").textContent    = isSelf ? "SELF" : shortAddr(delegatee);

        log("Wallet info refreshed.", "ok");
    } catch (e) {
        log("refreshWalletInfo error: " + e.message, "err");
    }
}

// ════════════════════════════════════════════════════════════════
//  Delegation
// ════════════════════════════════════════════════════════════════
async function delegateVotes() {
    const addr = document.getElementById("delegateeInput").value.trim();
    if (!ethers.isAddress(addr)) {
        return log("Invalid address.", "err");
    }
    await doDelegate(addr);
}

async function selfDelegate() {
    await doDelegate(walletAddress);
}

async function doDelegate(addr) {
    const btn = document.getElementById("delegateBtn");
    try {
        btn.disabled = true;
        log(`Delegating to ${addr}…`, "info");

        const tx = await tokenContract.delegate(addr);
        log(`Tx submitted: ${tx.hash}`, "info");
        await tx.wait();
        log("Delegation confirmed ✓", "ok");

        await refreshWalletInfo();
    } catch (e) {
        log("Delegation failed: " + e.message, "err");
    } finally {
        btn.disabled = false;
    }
}

// ════════════════════════════════════════════════════════════════
//  Proposals
// ════════════════════════════════════════════════════════════════
function addProposalById() {
    const raw = document.getElementById("proposalIdInput").value.trim();
    if (!raw) return;

    let id;
    try {
        id = BigInt(raw).toString();
    } catch {
        return log("Invalid proposal ID.", "err");
    }

    if (!trackedProposals.includes(id)) {
        trackedProposals.push(id);
        localStorage.setItem("dao_proposals", JSON.stringify(trackedProposals));
        log(`Tracking proposal ${id.slice(0, 10)}…`, "info");
    }

    document.getElementById("proposalIdInput").value = "";
    loadProposals();
}

async function loadProposals() {
    if (!governorContract) return;

    const container = document.getElementById("proposalsList");

    if (trackedProposals.length === 0) {
        container.innerHTML = '<p class="empty-msg">No proposals tracked yet.</p>';
        return;
    }

    container.innerHTML = '<div style="color:var(--muted);font-family:var(--mono);font-size:.72rem">Loading… <span class="spin"></span></div>';

    const cards = [];
    for (const id of trackedProposals) {
        cards.push(await buildProposalCard(id));
    }

    container.innerHTML = cards.join("");
}

async function buildProposalCard(id) {
    try {
        const [stateNum, votes, deadline, snapshot, hasVoted] = await Promise.all([
            governorContract.state(BigInt(id)),
            governorContract.proposalVotes(BigInt(id)),
            governorContract.proposalDeadline(BigInt(id)),
            governorContract.proposalSnapshot(BigInt(id)),
            walletAddress
                ? governorContract.hasVoted(BigInt(id), walletAddress)
                : Promise.resolve(false),
        ]);

        const stateLabel = STATE_LABELS[stateNum] ?? "Unknown";
        const total      = votes[0] + votes[1] + votes[2];
        const pFor     = total > 0n ? Number((votes[1] * 10000n) / total) / 100 : 0;
        const pAgainst = total > 0n ? Number((votes[0] * 10000n) / total) / 100 : 0;
        const pAbstain = total > 0n ? Number((votes[2] * 10000n) / total) / 100 : 0;

        const isActive = Number(stateNum) === 1;

        const voteButtons = isActive && !hasVoted
            ? `<div class="vote-actions">
           <button class="btn"      onclick="castVote('${id}', 1)">✓ FOR</button>
           <button class="btn red"  onclick="castVote('${id}', 0)">✗ AGAINST</button>
           <button class="btn blue" onclick="castVote('${id}', 2)">— ABSTAIN</button>
         </div>`
            : "";

        const alreadyVoted = hasVoted
            ? `<div class="already-voted">You have already voted on this proposal.</div>`
            : "";

        return `
      <div class="proposal-card">
        <div class="proposal-id">ID: ${id.slice(0, 20)}…</div>
        <div class="proposal-meta">
          <span class="proposal-state state-${stateNum}">${stateLabel}</span>
          <span class="proposal-meta-info">Snapshot: #${snapshot} · Deadline: #${deadline}</span>
          ${hasVoted ? '<span class="voted-badge">✓ VOTED</span>' : ""}
        </div>
        <div class="vote-bar-wrap">
          <div class="vote-bar">
            <div class="vote-for"     style="width:${pFor}%"></div>
            <div class="vote-against" style="width:${pAgainst}%"></div>
            <div class="vote-abstain" style="width:${pAbstain}%"></div>
          </div>
          <div class="vote-numbers">
            <span class="g">FOR ${fmtToken(votes[1])} (${pFor.toFixed(1)}%)</span>
            <span class="r">AGAINST ${fmtToken(votes[0])} (${pAgainst.toFixed(1)}%)</span>
            <span class="m">ABSTAIN ${fmtToken(votes[2])} (${pAbstain.toFixed(1)}%)</span>
          </div>
        </div>
        ${voteButtons}
        ${alreadyVoted}
      </div>`;

    } catch (e) {
        return `
      <div class="proposal-card" style="border-left-color:var(--red)">
        <div class="proposal-id">ID: ${id}</div>
        <div style="color:var(--red);font-family:var(--mono);font-size:.72rem">
          Error loading: ${e.message}
        </div>
      </div>`;
    }
}

// ════════════════════════════════════════════════════════════════
//  Cast Vote
// ════════════════════════════════════════════════════════════════
async function castVote(proposalId, support) {
    const labels = ["Against", "For", "Abstain"];
    try {
        log(`Casting vote: ${labels[support]} on proposal ${proposalId.slice(0, 10)}…`, "info");

        const tx = await governorContract.castVote(BigInt(proposalId), support);
        log(`Tx submitted: ${tx.hash}`, "info");
        await tx.wait();
        log(`Vote confirmed: ${labels[support]} ✓`, "ok");

        await loadProposals();
    } catch (e) {
        log("castVote failed: " + e.message, "err");
    }
}

// ════════════════════════════════════════════════════════════════
//  Helpers
// ════════════════════════════════════════════════════════════════
function fmtToken(bn) {
    const n = Number(ethers.formatEther(bn));
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + "M";
    if (n >= 1_000)     return (n / 1_000).toFixed(2) + "K";
    return n.toFixed(2);
}

function shortAddr(addr) {
    return addr.slice(0, 6) + "…" + addr.slice(-4);
}