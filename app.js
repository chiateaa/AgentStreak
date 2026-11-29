// AgentStreak frontend — static, no backend, no server-side sessions.
// Connects the user's own injected wallet (MetaMask / Binance Web3 Wallet).
// NEVER an Agentic Wallet QR login. Every transaction is signed by the user.

// Deployed 18 Nov 2026: 0x9ec470e39bd543d732daf06c5a01a825eca2bbc5 (BSC mainnet).
// Tx 0xfbdbd407584c3b7b2fb9eabe444cd41f2974fcfed47e0b31b21de0bd14a60459, block 134334097.
const CONTRACT_ADDRESS = "0x9ec470e39bd543d732daf06c5a01a825eca2bbc5";
const AGENT_ID_REGISTRY = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";
const BSC_CHAIN_ID = 56;
const BSC_PARAMS = {
  chainId: "0x38",
  chainName: "BNB Smart Chain",
  nativeCurrency: { name: "BNB", symbol: "BNB", decimals: 18 },
  rpcUrls: ["https://bsc-dataseed.bnbchain.org"],
  blockExplorerUrls: ["https://bscscan.com"],
};

const STREAK_ABI = [
  "function checkIn() external",
  "function streakOf(address) view returns (uint256)",
  "function lastCheckInDay(address) view returns (uint256)",
  "function hasBadge(address) view returns (bool)",
  "function tierOfAddress(address) view returns (uint256)",
  "function tokenOf(address) view returns (uint256)",
  "function totalCheckIns() view returns (uint256)",
  "function totalBadges() view returns (uint256)",
  "function paused() view returns (bool)",
];
const AGENT_ID_ABI = ["function balanceOf(address) view returns (uint256)"];

const TIERS = ["None", "🥉 Bronze", "🥈 Silver", "🥇 Gold", "💎 Diamond"];

let provider = null;
let signer = null;
let account = null;
let streakContract = null;

const $ = (id) => document.getElementById(id);

function setStatus(msg) {
  $("tx-status").textContent = msg;
}

function shortAddr(a) {
  return a ? a.slice(0, 6) + "…" + a.slice(-4) : "—";
}

async function ensureBsc() {
  const net = await provider.getNetwork();
  if (Number(net.chainId) === BSC_CHAIN_ID) return true;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: BSC_PARAMS.chainId }],
    });
    return true;
  } catch (e) {
    if (e && e.code === 4902) {
      await window.ethereum.request({ method: "wallet_addEthereumChain", params: [BSC_PARAMS] });
      return true;
    }
    throw e;
  }
}

async function refreshNetworkStats() {
  try {
    if (!streakContract) return;
    const [tc, tb] = await Promise.all([streakContract.totalCheckIns(), streakContract.totalBadges()]);
    $("stat-total-checkins").textContent = tc.toString();
    $("stat-total-badges").textContent = tb.toString();
  } catch (e) {
    console.warn("network stats failed", e);
  }
}

async function refreshUser() {
  if (!account || !streakContract) return;
  const agentId = new ethers.Contract(AGENT_ID_REGISTRY, AGENT_ID_ABI, provider);
  const [isHolder, hasBadge, streak, tier, tokenId, lastDay, paused] = await Promise.all([
    agentId.balanceOf(account),
    streakContract.hasBadge(account),
    streakContract.streakOf(account),
    streakContract.tierOfAddress(account),
    streakContract.tokenOf(account),
    streakContract.lastCheckInDay(account),
    streakContract.paused(),
  ]);
  const today = Math.floor(Date.now() / 1000 / 86400);
  const checkedInToday = lastDay !== 0n && Number(lastDay) === today;

  $("stat-address").textContent = shortAddr(account);
  $("stat-agentid").textContent = isHolder > 0n ? "✅ Holder" : "❌ Not a holder";
  $("stat-badge").textContent = hasBadge ? "#" + tokenId.toString() : "— (check in to mint)";
  $("stat-streak").textContent = streak.toString() + (streak > 0n ? " 🔥" : "");
  $("stat-tier").textContent = TIERS[Number(tier)] || "—";
  $("stat-today").textContent = checkedInToday ? "✅ Done" : "Not yet";

  const btn = $("checkin-btn");
  if (paused) {
    btn.disabled = true;
    btn.textContent = "Paused";
    setStatus("Check-ins are paused by the owner right now.");
  } else if (isHolder === 0n) {
    btn.disabled = true;
    btn.textContent = "Need an Agent ID";
    setStatus("This wallet does not hold an Agent ID, so it cannot check in.");
  } else if (checkedInToday) {
    btn.disabled = true;
    btn.textContent = "Checked in ✓";
    setStatus("Already checked in today. Come back tomorrow to keep the streak!");
  } else {
    btn.disabled = false;
    btn.textContent = hasBadge ? "Check In — keep the streak!" : "Check In — mint your badge";
    setStatus("");
  }
}

async function connect() {
  if (!window.ethereum) {
    $("wallet-status").textContent = "No injected wallet found. Install MetaMask or Binance Web3 Wallet extension first.";
    return;
  }
  try {
    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    await ensureBsc();
    signer = await provider.getSigner();
    account = await signer.getAddress();
    streakContract = new ethers.Contract(CONTRACT_ADDRESS, STREAK_ABI, provider);
    $("wallet-status").textContent = "Connected: " + shortAddr(account);
    $("connect-btn").textContent = "Connected ✓";
    $("connect-btn").disabled = true;
    $("streak-panel").classList.remove("hidden");
    await refreshUser();
    await refreshNetworkStats();
    window.ethereum.on("accountsChanged", () => location.reload());
    window.ethereum.on("chainChanged", () => location.reload());
  } catch (e) {
    $("wallet-status").textContent = "Connection failed: " + (e && e.message ? e.message : e);
  }
}

async function checkIn() {
  if (!signer || !streakContract) return;
  const btn = $("checkin-btn");
  btn.disabled = true;
  setStatus("Waiting for you to confirm in your wallet…");
  try {
    const contractWithSigner = streakContract.connect(signer);
    const tx = await contractWithSigner.checkIn();
    setStatus("Transaction sent: " + tx.hash + " — waiting for confirmation…");
    const receipt = await tx.wait();
    if (receipt.status === 1) {
      setStatus("✅ Checked in! Streak updated.");
    } else {
      setStatus("Transaction failed on-chain. Nothing was minted.");
    }
  } catch (e) {
    const msg = (e && e.message) || String(e);
    if (/user rejected|User denied/i.test(msg)) {
      setStatus("You rejected the transaction. No problem — try again when ready.");
    } else if (/AlreadyCheckedIn/i.test(msg)) {
      setStatus("Already checked in today.");
    } else if (/NotAgentHolder/i.test(msg)) {
      setStatus("This wallet does not hold an Agent ID.");
    } else {
      setStatus("Check-in failed: " + msg.slice(0, 200));
    }
  }
  await refreshUser();
  await refreshNetworkStats();
}

$("connect-btn").addEventListener("click", connect);
$("checkin-btn").addEventListener("click", checkIn);

// Static info that does not need a wallet.
(function init() {
  if (CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") {
    $("stat-contract").textContent = "not deployed yet";
    $("contract-link").textContent = "contract not deployed yet";
    $("contract-link").removeAttribute("href");
  } else {
    $("stat-contract").textContent = shortAddr(CONTRACT_ADDRESS);
    const link = $("contract-link");
    link.href = "https://bscscan.com/address/" + CONTRACT_ADDRESS;
    link.textContent = shortAddr(CONTRACT_ADDRESS);
  }
  if (window.ethereum) refreshNetworkStatsReadOnly();
})();

// Read-only network stats without a wallet (public RPC).
async function refreshNetworkStatsReadOnly() {
  try {
    if (CONTRACT_ADDRESS === "0x0000000000000000000000000000000000000000") return;
    const ro = new ethers.JsonRpcProvider("https://bsc-dataseed.bnbchain.org");
    const c = new ethers.Contract(CONTRACT_ADDRESS, STREAK_ABI, ro);
    const [tc, tb] = await Promise.all([c.totalCheckIns(), c.totalBadges()]);
    $("stat-total-checkins").textContent = tc.toString();
    $("stat-total-badges").textContent = tb.toString();
  } catch (e) {
    console.warn("read-only stats failed", e);
  }
}
