// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title AgentStreak — daily check-in soulbound badges for Binance Agent ID holders.
/// @notice Free to use (value 0 + gas). The SPACE ID Agent ID registry is the access
///         control: only wallets holding an Agent ID can check in. Badges are soulbound
///         (non-transferable, no approvals ever). No payments, no fees, no token.
/// @dev Single file, no imports — small bytecode, easy BscScan verification.
interface IAgentID {
    function balanceOf(address owner) external view returns (uint256);
}

contract AgentStreak {
    string public name = "AgentStreak";
    string public symbol = "ASTRK";

    /// @notice SPACE ID Agent ID registry (ERC-721, non-transferable).
    address public constant AGENT_ID =
        0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F;

    address public owner;
    bool public paused;
    string public baseURI;

    uint256 public totalCheckIns;
    uint256 public totalBadges;
    uint256 private _nextTokenId;

    /// @notice Badge tokenId owned by an address (0 = no badge yet).
    mapping(address => uint256) public tokenOf;
    /// @notice Current consecutive-day streak per address.
    mapping(address => uint256) public streakOf;
    /// @notice Last check-in day (UTC, block.timestamp / 1 days) per address.
    mapping(address => uint256) public lastCheckInDay;
    mapping(uint256 => address) private _ownerOfToken;

    event CheckIn(
        address indexed user,
        uint256 indexed tokenId,
        uint256 streak,
        uint256 day
    );
    event BadgeMinted(address indexed user, uint256 indexed tokenId);
    event Paused(address indexed by);
    event Unpaused(address indexed by);
    event BaseURISet(string baseURI);
    event Transfer(
        address indexed from,
        address indexed to,
        uint256 indexed tokenId
    );

    error NotAgentHolder();
    error AlreadyCheckedIn();
    error Soulbound();
    error PausedContract();
    error NotOwner();
    error NonexistentToken();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address _owner) {
        owner = _owner;
    }

    // ---- core ----

    /// @notice Daily check-in. Mints the caller's soulbound badge on first check-in.
    /// @dev Streak increments only on consecutive UTC days; a missed day resets to 1.
    function checkIn() external {
        if (paused) revert PausedContract();
        if (!_isAgentHolder(msg.sender)) revert NotAgentHolder();

        uint256 day = block.timestamp / 1 days;
        uint256 lastDay = lastCheckInDay[msg.sender];
        if (lastDay != 0 && day == lastDay) revert AlreadyCheckedIn();

        uint256 tokenId = tokenOf[msg.sender];
        uint256 streak;
        if (lastDay == 0) {
            streak = 1;
            tokenId = ++_nextTokenId;
            tokenOf[msg.sender] = tokenId;
            _ownerOfToken[tokenId] = msg.sender;
            totalBadges += 1;
            emit BadgeMinted(msg.sender, tokenId);
            emit Transfer(address(0), msg.sender, tokenId);
        } else if (day == lastDay + 1) {
            streak = streakOf[msg.sender] + 1;
        } else {
            streak = 1;
        }

        streakOf[msg.sender] = streak;
        lastCheckInDay[msg.sender] = day;
        totalCheckIns += 1;
        emit CheckIn(msg.sender, tokenId, streak, day);
    }

    function _isAgentHolder(address user) internal view returns (bool) {
        return IAgentID(AGENT_ID).balanceOf(user) > 0;
    }

    // ---- views ----

    function hasBadge(address user) external view returns (bool) {
        return tokenOf[user] != 0;
    }

    /// @notice Badge tier from a streak: 0=None, 1=Bronze (1-6), 2=Silver (7-29),
    ///         3=Gold (30-89), 4=Diamond (90+).
    function tierOf(uint256 streak) public pure returns (uint256) {
        if (streak == 0) return 0;
        if (streak < 7) return 1;
        if (streak < 30) return 2;
        if (streak < 90) return 3;
        return 4;
    }

    function tierOfAddress(address user) external view returns (uint256) {
        return tierOf(streakOf[user]);
    }

    function balanceOf(address user) external view returns (uint256) {
        return tokenOf[user] == 0 ? 0 : 1;
    }

    function ownerOf(uint256 tokenId) external view returns (address) {
        address tokenOwner = _ownerOfToken[tokenId];
        if (tokenOwner == address(0)) revert NonexistentToken();
        return tokenOwner;
    }

    /// @notice Metadata follows the owner's CURRENT tier, so a badge levels up
    ///         (bronze -> silver -> gold -> diamond) as the streak grows.
    function tokenURI(uint256 tokenId) external view returns (string memory) {
        address tokenOwner = _ownerOfToken[tokenId];
        if (tokenOwner == address(0)) revert NonexistentToken();
        if (bytes(baseURI).length == 0) return "";
        return
            string(
                abi.encodePacked(
                    baseURI,
                    _tierName(tierOf(streakOf[tokenOwner])),
                    ".json"
                )
            );
    }

    function _tierName(uint256 tier) internal pure returns (string memory) {
        if (tier == 1) return "bronze";
        if (tier == 2) return "silver";
        if (tier == 3) return "gold";
        if (tier == 4) return "diamond";
        return "none";
    }

    function supportsInterface(bytes4 interfaceId) external pure returns (bool) {
        return
            interfaceId == 0x01ffc9a7 || // ERC165
            interfaceId == 0x80ac58cd || // ERC721
            interfaceId == 0x5b5e139f; // ERC721Metadata
    }

    function getApproved(uint256 tokenId) external view returns (address) {
        if (_ownerOfToken[tokenId] == address(0)) revert NonexistentToken();
        return address(0);
    }

    function isApprovedForAll(
        address,
        address
    ) external pure returns (bool) {
        return false;
    }

    // ---- soulbound: every transfer / approval reverts ----

    function approve(address, uint256) external pure {
        revert Soulbound();
    }

    function setApprovalForAll(address, bool) external pure {
        revert Soulbound();
    }

    function transferFrom(address, address, uint256) external pure {
        revert Soulbound();
    }

    function safeTransferFrom(address, address, uint256) external pure {
        revert Soulbound();
    }

    function safeTransferFrom(
        address,
        address,
        uint256,
        bytes calldata
    ) external pure {
        revert Soulbound();
    }

    // ---- admin (owner only) ----

    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    function setBaseURI(string calldata uri) external onlyOwner {
        baseURI = uri;
        emit BaseURISet(uri);
    }

    // ---- helpers ----
}
