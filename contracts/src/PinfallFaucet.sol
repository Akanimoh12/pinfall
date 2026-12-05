// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {MockToken} from "./tokens/MockToken.sol";

/// @title PinfallFaucet
/// @notice Hands out test mWETH and mUSDC so anyone can try Pinfall on testnet.
contract PinfallFaucet {
    error TooSoon(uint256 nextClaimAt);

    MockToken public immutable weth;
    MockToken public immutable usdc;
    uint256 public constant WETH_DRIP = 5 ether;        // 5 mWETH
    uint256 public constant USDC_DRIP = 15_000 ether;   // 15,000 mUSDC (18 decimals on testnet)
    uint256 public constant COOLDOWN = 1 hours;

    mapping(address => uint256) public lastClaimAt;

    event Claimed(address indexed user, uint256 wethAmount, uint256 usdcAmount);

    constructor(MockToken weth_, MockToken usdc_) {
        weth = weth_;
        usdc = usdc_;
    }

    function nextClaimAt(address user) public view returns (uint256) {
        uint256 last = lastClaimAt[user];
        return last == 0 ? 0 : last + COOLDOWN;
    }

    function claim() external {
        uint256 next = nextClaimAt(msg.sender);
        if (block.timestamp < next) revert TooSoon(next);
        lastClaimAt[msg.sender] = block.timestamp;
        weth.mint(msg.sender, WETH_DRIP);
        usdc.mint(msg.sender, USDC_DRIP);
        emit Claimed(msg.sender, WETH_DRIP, USDC_DRIP);
    }
}
