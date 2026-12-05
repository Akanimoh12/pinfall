// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {ISystemContract} from "@reactive/src/interfaces/ISystemContract.sol";
import {AbstractReactive} from "@reactive/src/base/AbstractReactive.sol";

/// @title PinfallReactive
/// @notice The referee. It lives on Reactive Network (Omni) and watches two things on Unichain:
///   - the Uniswap v4 pool's Swap events, to know where the price is (the pool tick),
///   - PinfallBook's events, to know which stops exist and which are counting.
/// It also listens to Reactive's every-block cron, which is its clock for the count.
///
/// It never moves funds. It only asks PinfallBook to arm, disarm or fire a stop, and PinfallBook
/// checks every request against the live pool before acting.
contract PinfallReactive is AbstractReactive {
    // ---------------------------------------------------------------- topics
    uint256 internal constant SWAP_TOPIC =
        uint256(keccak256("Swap(bytes32,address,int128,int128,uint160,uint128,int24,uint24)"));
    uint256 internal constant PLACED_TOPIC =
        uint256(keccak256("StopPlaced(uint256,address,bool,uint128,int24,uint32,uint160,int24)"));
    uint256 internal constant ARMED_TOPIC = uint256(keccak256("Armed(uint256,uint64,int24)"));
    uint256 internal constant KICKED_TOPIC = uint256(keccak256("KickedOut(uint256,int24)"));
    uint256 internal constant PINNED_TOPIC =
        uint256(keccak256("Pinned(uint256,address,uint256,uint256,uint256,int24)"));
    uint256 internal constant FLOORED_TOPIC = uint256(keccak256("Floored(uint256,int24)"));
    uint256 internal constant CANCELLED_TOPIC = uint256(keccak256("StopCancelled(uint256)"));

    /// @dev Reactive's cron source and the every-block (~1s on Omni) topic.
    address internal constant CRON_SOURCE = 0x0000000000000000000000000000000000fffFfF;
    uint256 internal constant CRON1_TOPIC = 0xf02d6ea5c22a71cffe930a4523fcb4f129be6c804db50e4202fb4e0b07ccb514;

    uint64 internal constant GAS_SMALL = 250_000;
    uint64 internal constant GAS_FIRE = 900_000;
    uint64 internal constant RESEND_TICKS = 5; // retry an unanswered arm/disarm after ~5s
    uint64 internal constant FIRE_RETRY_TICKS = 2; // retry fire every ~2s until it lands
    uint256 public constant MAX_OPEN = 64;

    enum Action {
        None,
        Arm,
        Disarm,
        Fire
    }

    struct Track {
        bool open;
        bool zeroForOne;
        bool armed;
        Action lastAction;
        int24 triggerTick;
        uint32 holdSecs;
        uint64 armedAtTick; // cron count when Armed was seen
        uint64 lastSentTick; // cron count of the last request
    }

    error NotOwner();

    // ---------------------------------------------------------------- config
    address public immutable owner;
    uint256 public immutable originChainId;
    address public immutable poolManager;
    uint256 public immutable poolId;
    address public immutable book;

    // ---------------------------------------------------------------- state
    mapping(uint256 => Track) public tracks;
    uint256[] public openIds;
    mapping(uint256 => uint256) internal _indexOf; // id => index + 1

    int24 public lastTick;
    bool public haveTick;
    uint64 public cronCount;
    bool public cronPaused;

    event Watching(uint256 indexed id, int24 triggerTick, uint32 holdSecs);
    event Requested(uint256 indexed id, Action action, int24 tick, uint64 cron);
    event Dropped(uint256 indexed id);

    constructor(uint256 originChainId_, address poolManager_, bytes32 poolId_, address book_) payable {
        owner = msg.sender;
        originChainId = originChainId_;
        poolManager = poolManager_;
        poolId = uint256(poolId_);
        book = book_;

        // Price: Swap events of our pool only (topic1 = pool id).
        SYSTEM.subscribe(originChainId_, poolManager_, SWAP_TOPIC, uint256(poolId_), REACTIVE_IGNORE, REACTIVE_IGNORE);
        // Stops: the book's lifecycle events.
        uint256[6] memory topics = [PLACED_TOPIC, ARMED_TOPIC, KICKED_TOPIC, PINNED_TOPIC, FLOORED_TOPIC, CANCELLED_TOPIC];
        for (uint256 i; i < topics.length; ++i) {
            SYSTEM.subscribe(originChainId_, book_, topics[i], REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
        }
        // Clock: every Reactive block.
        SYSTEM.subscribe(block.chainid, CRON_SOURCE, CRON1_TOPIC, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    // ---------------------------------------------------------------- entry point
    function react(LogRecord calldata log_) external onlySystem {
        if (log_.chainId == block.chainid && log_.contractAddress == CRON_SOURCE && log_.topic0 == CRON1_TOPIC) {
            _onCron();
            return;
        }
        if (log_.chainId != originChainId) return;

        if (log_.contractAddress == poolManager && log_.topic0 == SWAP_TOPIC && log_.topic1 == poolId) {
            (,,,, int24 tick,) = abi.decode(log_.data, (int128, int128, uint160, uint128, int24, uint24));
            _setTick(tick);
            _evaluateAll(false);
            return;
        }

        if (log_.contractAddress != book) return;
        uint256 id = log_.topic1;

        if (log_.topic0 == PLACED_TOPIC) {
            (bool zeroForOne,, int24 triggerTick, uint32 holdSecs,, int24 tickNow) =
                abi.decode(log_.data, (bool, uint128, int24, uint32, uint160, int24));
            _setTick(tickNow);
            _open(id, zeroForOne, triggerTick, holdSecs);
            _evaluate(id, false);
        } else if (log_.topic0 == ARMED_TOPIC) {
            (, int24 tick) = abi.decode(log_.data, (uint64, int24));
            Track storage t = tracks[id];
            t.armed = true;
            t.armedAtTick = cronCount;
            t.lastAction = Action.None;
            _setTick(tick);
        } else if (log_.topic0 == KICKED_TOPIC) {
            int24 tick = abi.decode(log_.data, (int24));
            Track storage t = tracks[id];
            t.armed = false;
            t.lastAction = Action.None;
            _setTick(tick);
        } else if (log_.topic0 == PINNED_TOPIC || log_.topic0 == FLOORED_TOPIC || log_.topic0 == CANCELLED_TOPIC) {
            _close(id);
        }
    }

    // ---------------------------------------------------------------- owner
    function pauseCron() external {
        if (msg.sender != owner) revert NotOwner();
        if (cronPaused) return;
        cronPaused = true;
        SYSTEM.unsubscribe(block.chainid, CRON_SOURCE, CRON1_TOPIC, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    function resumeCron() external {
        if (msg.sender != owner) revert NotOwner();
        if (!cronPaused) return;
        cronPaused = false;
        SYSTEM.subscribe(block.chainid, CRON_SOURCE, CRON1_TOPIC, REACTIVE_IGNORE, REACTIVE_IGNORE, REACTIVE_IGNORE);
    }

    function coverDebt() external {
        _coverDebt();
    }

    function withdraw(address payable to, uint256 amount) external {
        if (msg.sender != owner) revert NotOwner();
        _pay(to, amount);
    }

    function openCount() external view returns (uint256) {
        return openIds.length;
    }

    // ---------------------------------------------------------------- logic
    function _onCron() internal {
        unchecked {
            ++cronCount;
        }
        _evaluateAll(true);
    }

    function _evaluateAll(bool isCron) internal {
        uint256 n = openIds.length;
        for (uint256 i; i < n; ++i) {
            _evaluate(openIds[i], isCron);
        }
    }

    /// @dev The whole referee in one place:
    ///   not armed + past the line      -> arm
    ///   armed + back over the line     -> disarm (kick-out)
    ///   armed + held for the count     -> fire (only on a clock tick)
    function _evaluate(uint256 id, bool isCron) internal {
        Track storage t = tracks[id];
        if (!t.open || !haveTick) return;
        bool past = t.zeroForOne ? lastTick <= t.triggerTick : lastTick >= t.triggerTick;
        uint64 now_ = cronCount;

        if (!t.armed) {
            if (past && !_recently(t, Action.Arm, RESEND_TICKS)) _request(id, t, Action.Arm, "arm(address,uint256)", GAS_SMALL);
            return;
        }
        if (!past) {
            if (!_recently(t, Action.Disarm, RESEND_TICKS)) {
                _request(id, t, Action.Disarm, "disarm(address,uint256)", GAS_SMALL);
            }
            return;
        }
        if (isCron && now_ - t.armedAtTick >= t.holdSecs && !_recently(t, Action.Fire, FIRE_RETRY_TICKS)) {
            _request(id, t, Action.Fire, "fire(address,uint256)", GAS_FIRE);
        }
    }

    function _recently(Track storage t, Action a, uint64 window) internal view returns (bool) {
        return t.lastAction == a && cronCount - t.lastSentTick < window;
    }

    function _request(uint256 id, Track storage t, Action a, string memory sig, uint64 gasLimit) internal {
        t.lastAction = a;
        t.lastSentTick = cronCount;
        // The first argument is a placeholder: Reactive overwrites it with this contract's address.
        SYSTEM.requestCallbackV_1_0(
            ISystemContract.CallbackConfiguration_V_1_0({
                chainId: originChainId,
                recipient: book,
                gasLimit: gasLimit,
                payload: abi.encodeWithSignature(sig, address(0), id)
            })
        );
        emit Requested(id, a, lastTick, cronCount);
    }

    function _setTick(int24 tick) internal {
        lastTick = tick;
        haveTick = true;
    }

    function _open(uint256 id, bool zeroForOne, int24 triggerTick, uint32 holdSecs) internal {
        if (_indexOf[id] != 0) return;
        if (openIds.length >= MAX_OPEN) {
            emit Dropped(id);
            return;
        }
        tracks[id] = Track({
            open: true,
            zeroForOne: zeroForOne,
            armed: false,
            lastAction: Action.None,
            triggerTick: triggerTick,
            holdSecs: holdSecs,
            armedAtTick: 0,
            lastSentTick: 0
        });
        openIds.push(id);
        _indexOf[id] = openIds.length;
        emit Watching(id, triggerTick, holdSecs);
    }

    function _close(uint256 id) internal {
        uint256 idx = _indexOf[id];
        tracks[id].open = false;
        tracks[id].armed = false;
        if (idx == 0) return;
        uint256 last = openIds[openIds.length - 1];
        openIds[idx - 1] = last;
        _indexOf[last] = idx;
        openIds.pop();
        delete _indexOf[id];
    }
}
