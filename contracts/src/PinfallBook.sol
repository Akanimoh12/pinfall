// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "v4-core/src/types/PoolId.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {StateLibrary} from "v4-core/src/libraries/StateLibrary.sol";
import {TickMath} from "v4-core/src/libraries/TickMath.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {IPayable} from "@reactive/src/interfaces/IPayable.sol";
import {AbstractPayer} from "@reactive/src/base/AbstractPayer.sol";
import {V4Swapper} from "./base/V4Swapper.sol";

/// @title PinfallBook
/// @notice Stop-loss orders that sell only when the drop HOLDS. A wick does not count.
///
/// Flow (on Unichain Sepolia):
///   1. A user places a stop: "sell X if price stays past my line for N seconds, never below my floor".
///   2. Pinfall's reactive contract on Reactive Network watches the pool. When price crosses the line,
///      it calls `arm()`, and this contract records the time.
///   3. If price bounces back, the reactive contract calls `disarm()`: a kick-out, no sale.
///   4. When N seconds have passed, the reactive contract calls `fire()`. This contract checks
///      everything again itself (still past the line? held long enough?) and only then sells,
///      with the floor as a hard price limit.
///
/// The reactive contract can only make these calls through Reactive's callback proxy, and every
/// sale is checked here against the live pool state and the block timestamp.
contract PinfallBook is V4Swapper, AbstractPayer {
    using SafeERC20 for IERC20;
    using PoolIdLibrary for PoolKey;
    using StateLibrary for IPoolManager;

    // ---------------------------------------------------------------- errors
    error NotOwner();
    error NotStopOwner();
    error NotOpen();
    error BadAmount();
    error BadHold();
    error BadTick();
    error BadFloor();
    error UnknownSender(address sender);

    // ---------------------------------------------------------------- types
    enum Status {
        None,
        Open,
        Filled,
        Cancelled
    }

    struct Stop {
        address owner;
        bool zeroForOne; // true = selling currency0, false = selling currency1
        Status status;
        uint32 holdSecs; // the count
        int24 triggerTick; // the line, as a pool tick
        uint64 placedAt;
        uint64 armedAt; // 0 = not armed
        uint128 amountIn;
        uint160 floorSqrtPriceX96; // never sell past this price
    }

    // ---------------------------------------------------------------- constants
    uint32 public constant MIN_HOLD = 1;
    uint32 public constant MAX_HOLD = 3600;

    // ---------------------------------------------------------------- storage
    address public immutable owner;
    PoolId public immutable poolId;
    Currency public immutable currency0;
    Currency public immutable currency1;
    uint24 public immutable fee;
    int24 public immutable tickSpacing;

    /// @notice The reactive contract allowed to send callbacks. Set once it is deployed on Reactive.
    address public reactive;

    uint256 public nextId = 1;
    mapping(uint256 => Stop) internal _stops;
    mapping(address => uint256[]) internal _stopsOf;

    // ---------------------------------------------------------------- events
    // The reactive contract subscribes to these, so keep the signatures in sync with PinfallReactive.
    event StopPlaced(
        uint256 indexed id,
        address indexed owner,
        bool zeroForOne,
        uint128 amountIn,
        int24 triggerTick,
        uint32 holdSecs,
        uint160 floorSqrtPriceX96,
        int24 tickNow
    );
    event Armed(uint256 indexed id, uint64 armedAt, int24 tick);
    event KickedOut(uint256 indexed id, int24 tick);
    event Pinned(uint256 indexed id, address indexed owner, uint256 amountIn, uint256 amountOut, uint256 refund, int24 tick);
    event Floored(uint256 indexed id, int24 tick);
    event StopCancelled(uint256 indexed id);
    event ReactiveSet(address indexed reactive);

    // ---------------------------------------------------------------- setup
    constructor(IPoolManager poolManager_, PoolKey memory key_, IPayable callbackProxy_)
        payable
        V4Swapper(poolManager_)
        AbstractPayer(callbackProxy_)
    {
        owner = msg.sender;
        poolId = key_.toId();
        currency0 = key_.currency0;
        currency1 = key_.currency1;
        fee = key_.fee;
        tickSpacing = key_.tickSpacing;
        if (address(key_.hooks) != address(0)) revert BadTick(); // a plain pool keeps the demo simple
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    /// @dev The callback proxy injects the reactive contract's address as the first argument.
    modifier onlyReactive(address sender) {
        _onlyServiceProvider();
        if (sender != reactive || sender == address(0)) revert UnknownSender(sender);
        _;
    }

    function setReactive(address reactive_) external onlyOwner {
        reactive = reactive_;
        emit ReactiveSet(reactive_);
    }

    /// @notice Settle any callback debt with the ETH this contract holds.
    function coverDebt() external {
        _coverDebt();
    }

    function withdrawEth(address payable to, uint256 amount) external onlyOwner {
        _pay(to, amount);
    }

    // ---------------------------------------------------------------- views
    function poolKey() public view returns (PoolKey memory key) {
        key.currency0 = currency0;
        key.currency1 = currency1;
        key.fee = fee;
        key.tickSpacing = tickSpacing;
    }

    function getStop(uint256 id) external view returns (Stop memory) {
        return _stops[id];
    }

    function stopsOf(address user) external view returns (uint256[] memory) {
        return _stopsOf[user];
    }

    function currentTick() public view returns (int24 tick) {
        (, tick,,) = poolManager.getSlot0(poolId);
    }

    function currentSqrtPriceX96() public view returns (uint160 sqrtPriceX96) {
        (sqrtPriceX96,,,) = poolManager.getSlot0(poolId);
    }

    /// @notice True when the price is past the stop's line right now.
    function isPastLine(uint256 id) public view returns (bool) {
        return _past(_stops[id], currentTick());
    }

    /// @notice Earliest time the stop could sell, or 0 when it is not armed.
    function fireableAt(uint256 id) external view returns (uint256) {
        Stop storage s = _stops[id];
        return s.armedAt == 0 ? 0 : uint256(s.armedAt) + s.holdSecs;
    }

    // ---------------------------------------------------------------- user actions
    /// @param zeroForOne true to sell currency0 for currency1.
    /// @param amountIn Tokens to sell.
    /// @param triggerTick The line, as a tick. Selling currency0 triggers at tick <= line; selling
    ///        currency1 triggers at tick >= line.
    /// @param holdSecs How long price must stay past the line.
    /// @param floorSqrtPriceX96 Hard price limit for the sale.
    function placeStop(bool zeroForOne, uint128 amountIn, int24 triggerTick, uint32 holdSecs, uint160 floorSqrtPriceX96)
        external
        returns (uint256 id)
    {
        if (amountIn == 0) revert BadAmount();
        if (holdSecs < MIN_HOLD || holdSecs > MAX_HOLD) revert BadHold();
        if (triggerTick <= TickMath.MIN_TICK || triggerTick >= TickMath.MAX_TICK) revert BadTick();
        if (floorSqrtPriceX96 <= TickMath.MIN_SQRT_PRICE || floorSqrtPriceX96 >= TickMath.MAX_SQRT_PRICE) {
            revert BadFloor();
        }
        // The floor has to sit beyond the line, or the stop could never sell.
        uint160 lineSqrt = TickMath.getSqrtPriceAtTick(triggerTick);
        if (zeroForOne ? floorSqrtPriceX96 >= lineSqrt : floorSqrtPriceX96 <= lineSqrt) revert BadFloor();

        Currency cIn = zeroForOne ? currency0 : currency1;
        IERC20(Currency.unwrap(cIn)).safeTransferFrom(msg.sender, address(this), amountIn);

        id = nextId++;
        _stops[id] = Stop({
            owner: msg.sender,
            zeroForOne: zeroForOne,
            status: Status.Open,
            holdSecs: holdSecs,
            triggerTick: triggerTick,
            placedAt: uint64(block.timestamp),
            armedAt: 0,
            amountIn: amountIn,
            floorSqrtPriceX96: floorSqrtPriceX96
        });
        _stopsOf[msg.sender].push(id);

        emit StopPlaced(id, msg.sender, zeroForOne, amountIn, triggerTick, holdSecs, floorSqrtPriceX96, currentTick());
    }

    function cancelStop(uint256 id) external {
        Stop storage s = _stops[id];
        if (s.owner != msg.sender) revert NotStopOwner();
        if (s.status != Status.Open) revert NotOpen();
        s.status = Status.Cancelled;
        s.armedAt = 0;
        _tokenIn(s).safeTransfer(s.owner, s.amountIn);
        emit StopCancelled(id);
    }

    // ---------------------------------------------------------------- reactive callbacks
    /// @notice Price crossed the line: start the count.
    function arm(address sender, uint256 id) external onlyReactive(sender) {
        Stop storage s = _stops[id];
        if (s.status != Status.Open || s.armedAt != 0) return;
        int24 tick = currentTick();
        if (!_past(s, tick)) return; // already bounced: nothing to count
        s.armedAt = uint64(block.timestamp);
        emit Armed(id, s.armedAt, tick);
    }

    /// @notice Price came back over the line before the count: kick-out.
    function disarm(address sender, uint256 id) external onlyReactive(sender) {
        Stop storage s = _stops[id];
        if (s.status != Status.Open || s.armedAt == 0) return;
        int24 tick = currentTick();
        if (_past(s, tick)) return; // still down: keep counting
        s.armedAt = 0;
        emit KickedOut(id, tick);
    }

    /// @notice The count is up. Checks again, then sells with the floor as a hard limit.
    function fire(address sender, uint256 id) external onlyReactive(sender) {
        Stop storage s = _stops[id];
        if (s.status != Status.Open || s.armedAt == 0) return;

        (uint160 sqrtPriceX96, int24 tick,,) = poolManager.getSlot0(poolId);
        if (!_past(s, tick)) {
            s.armedAt = 0;
            emit KickedOut(id, tick);
            return;
        }
        if (block.timestamp < uint256(s.armedAt) + s.holdSecs) return; // too early: the reactive side retries

        uint128 amountIn = s.amountIn;
        address user = s.owner;
        s.status = Status.Filled; // effects before the external swap

        // Already past the floor: selling now would break the user's limit, so return the tokens.
        if (s.zeroForOne ? sqrtPriceX96 <= s.floorSqrtPriceX96 : sqrtPriceX96 >= s.floorSqrtPriceX96) {
            s.status = Status.Cancelled;
            _tokenIn(s).safeTransfer(user, amountIn);
            emit Floored(id, tick);
            return;
        }

        (uint256 spent, uint256 received) = _swapExactIn(
            SwapJob({
                key: poolKey(),
                zeroForOne: s.zeroForOne,
                amountIn: amountIn,
                sqrtPriceLimitX96: s.floorSqrtPriceX96,
                recipient: user
            })
        );
        uint256 refund = amountIn - spent;
        if (refund > 0) _tokenIn(s).safeTransfer(user, refund);
        emit Pinned(id, user, spent, received, refund, currentTick());
    }

    // ---------------------------------------------------------------- internals
    function _past(Stop storage s, int24 tick) internal view returns (bool) {
        return s.zeroForOne ? tick <= s.triggerTick : tick >= s.triggerTick;
    }

    function _tokenIn(Stop storage s) internal view returns (IERC20) {
        return IERC20(Currency.unwrap(s.zeroForOne ? currency0 : currency1));
    }
}
