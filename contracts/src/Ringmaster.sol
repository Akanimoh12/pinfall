// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "v4-core/src/types/PoolId.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {StateLibrary} from "v4-core/src/libraries/StateLibrary.sol";
import {TickMath} from "v4-core/src/libraries/TickMath.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {V4Swapper} from "./base/V4Swapper.sol";
import {MockToken} from "./tokens/MockToken.sol";

/// @title Ringmaster
/// @notice Testnet-only. Moves the demo pool so anyone can watch Pinfall react in the Arena:
///   - `drop(bps)`   pushes mWETH down by `bps` (a wick when followed by `bounce()`, a crash when not)
///   - `bounce()`    puts the price back where it was before the last drop
///   - `reset()`     puts the price back to the home price
/// It mints its own mock tokens, so nobody has to fund it.
contract Ringmaster is V4Swapper {
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    error BadBps();
    error NothingToBounce();
    error NotOwner();

    uint256 public constant MAX_BPS = 3000; // 30% max move
    uint256 internal constant BIG = 1e30; // "as much as needed": the price limit decides the size

    address public immutable owner;
    MockToken public immutable weth;
    MockToken public immutable usdc;
    PoolId public immutable poolId;
    bool public immutable wethIsToken0;
    Currency internal immutable c0;
    Currency internal immutable c1;
    uint24 internal immutable fee;
    int24 internal immutable spacing;

    uint160 public homeSqrtPriceX96;
    uint160 public beforeDropSqrtPriceX96;

    event Dropped(address indexed by, uint256 bps, int24 tickBefore, int24 tickAfter);
    event Bounced(address indexed by, int24 tickAfter);
    event Reset(address indexed by, int24 tickAfter);

    constructor(IPoolManager pm, PoolKey memory key, MockToken weth_, MockToken usdc_, uint160 homeSqrtPriceX96_)
        V4Swapper(pm)
    {
        owner = msg.sender;
        weth = weth_;
        usdc = usdc_;
        poolId = key.toId();
        c0 = key.currency0;
        c1 = key.currency1;
        fee = key.fee;
        spacing = key.tickSpacing;
        wethIsToken0 = Currency.unwrap(key.currency0) == address(weth_);
        homeSqrtPriceX96 = homeSqrtPriceX96_;
    }

    function setHome(uint160 sqrtPriceX96) external {
        if (msg.sender != owner) revert NotOwner();
        homeSqrtPriceX96 = sqrtPriceX96;
    }

    function price() public view returns (uint160 sqrtPriceX96, int24 tick) {
        (sqrtPriceX96, tick,,) = poolManager.getSlot0(poolId);
    }

    /// @notice Push mWETH's price down by `bps` basis points.
    function drop(uint256 bps) external {
        if (bps == 0 || bps > MAX_BPS) revert BadBps();
        (uint160 sqrtNow, int24 tickBefore) = price();
        beforeDropSqrtPriceX96 = sqrtNow;

        // sqrt(1 - bps/10000), scaled by 1e18
        uint256 factor = Math.sqrt((10_000 - bps) * 1e36 / 10_000);
        // WETH as token0: price(token1 per token0) falls  -> sqrt falls  -> sell token0
        // WETH as token1: price(token0 per token1) rises  -> sqrt rises  -> sell token1
        uint160 target = wethIsToken0
            ? uint160(uint256(sqrtNow) * factor / 1e18)
            : uint160(uint256(sqrtNow) * 1e18 / factor);
        _moveTo(target);
        (, int24 tickAfter) = price();
        emit Dropped(msg.sender, bps, tickBefore, tickAfter);
    }

    /// @notice Undo the last drop: the wick bounces back.
    function bounce() external {
        uint160 target = beforeDropSqrtPriceX96;
        if (target == 0) revert NothingToBounce();
        beforeDropSqrtPriceX96 = 0;
        _moveTo(target);
        (, int24 tickAfter) = price();
        emit Bounced(msg.sender, tickAfter);
    }

    /// @notice Back to the home price, from wherever the arena left it.
    function reset() external {
        beforeDropSqrtPriceX96 = 0;
        _moveTo(homeSqrtPriceX96);
        (, int24 tickAfter) = price();
        emit Reset(msg.sender, tickAfter);
    }

    function _moveTo(uint160 target) internal {
        (uint160 sqrtNow,) = price();
        if (target == sqrtNow) return;
        if (target <= TickMath.MIN_SQRT_PRICE) target = TickMath.MIN_SQRT_PRICE + 1;
        if (target >= TickMath.MAX_SQRT_PRICE) target = TickMath.MAX_SQRT_PRICE - 1;

        bool zeroForOne = target < sqrtNow; // price down = sell token0
        MockToken tokenIn = MockToken(Currency.unwrap(zeroForOne ? c0 : c1));
        tokenIn.mint(address(this), BIG);
        PoolKey memory key;
        key.currency0 = c0;
        key.currency1 = c1;
        key.fee = fee;
        key.tickSpacing = spacing;
        _swapExactIn(
            SwapJob({key: key, zeroForOne: zeroForOne, amountIn: BIG, sqrtPriceLimitX96: target, recipient: address(this)})
        );
    }
}
