# AgentStreak

Free daily check-in soulbound badges for Binance Agent ID holders on BNB Chain.

Holders check in once a day (UTC) to grow a consecutive-day streak. The first check-in mints a soulbound badge (ERC-721, non-transferable); streaks level the badge up through Bronze (1–6 days), Silver (7–29), Gold (30–89) and Diamond (90+). Missing a day resets the streak to 1.

There is no token, no fee, no sale and no promised return — check-ins cost only BNB network gas.

## Contract (BNB Chain mainnet)

- **Address:** `0x9ec470e39bd543d732daf06c5a01a825eca2bbc5`
- **Source:** `contracts/AgentStreak.sol` (single file, MIT, solc 0.8.26)
- **Verification:** Sourcify exact_match (creation + runtime)
- **BscScan:** https://bscscan.com/address/0x9ec470e39bd543d732daf06c5a01a825eca2bbc5

Agent ID is the core access control: `checkIn()` requires `balanceOf(msg.sender) > 0` on the SPACE ID Agent ID registry (`0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`). Wallets without an Agent ID cannot interact at all. Each Agent ID wallet owns exactly one badge and one streak.

The owner (putz.ai) can ONLY pause/unpause check-ins and set the metadata baseURI. The owner CANNOT mint badges, charge fees, withdraw funds (the contract never holds BNB), transfer badges, or change streaks. All transfer and approval functions revert (soulbound).

## Website

Static site in this repo's root (`index.html`, `app.js`, `style.css`, `assets/`, `metadata/`). No backend, no server-side sessions — it connects the user's own injected wallet.

Built for the Binance Agent ID Hackathon (60,000 USDC prize pool).
