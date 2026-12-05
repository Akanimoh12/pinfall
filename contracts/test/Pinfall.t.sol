// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Test, Vm} from "forge-std/Test.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "v4-core/src/types/PoolId.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {TickMath} from "v4-core/src/libraries/TickMath.sol";
import {ModifyLiquidityParams} from "v4-core/src/types/PoolOperation.sol";
import {PoolModifyLiquidityTest} from "v4-core/src/test/PoolModifyLiquidityTest.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IPayable} from "@reactive/src/interfaces/IPayable.sol";
import {IReactive} from "@reactive/src/interfaces/IReactive.sol";

import {MockToken} from "../src/tokens/MockToken.sol";
import {PinfallBook} from "../src/PinfallBook.sol";
import {PinfallReactive} from "../src/PinfallReactive.sol";
import {PinfallFaucet} from "../src/PinfallFaucet.sol";
import {Ringmaster} from "../src/Ringmaster.sol";
import {MockSystem} from "./utils/MockSystem.sol";

/// @notice End-to-end on a local chain: a real v4 PoolManager, the book, the reactive contract fed
///         with the real logs, callbacks relayed the way Reactive's callback proxy would, and a
///         clock that ticks like Reactive's cron.
contract PinfallTest is Test {
    using PoolIdLibrary for PoolKey;

    address constant SYSTEM = 0x8888888888888888888888888888888888888888;
    address constant CRON_SOURCE = 0x0000000000000000000000000000000000fffFfF;
    uint256 constant CRON1 = 0xf02d6ea5c22a71cffe930a4523fcb4f129be6c804db50e4202fb4e0b07ccb514;
    address constant PROXY = address(0xCA11BAC4);

    IPoolManager manager;
    MockToken weth;
    MockToken usdc;
    PoolKey key;
    bool wethIs0;
    PinfallBook book;
    PinfallReactive reactive;
    Ringmaster ring;
    PinfallFaucet faucet;
    address alice = makeAddr("alice");

    function setUp() public {
        manager = IPoolManager(deployCode("PoolManager.sol:PoolManager", abi.encode(address(this))));
        weth = new MockToken("Mock WETH", "mWETH");
        usdc = new MockToken("Mock USDC", "mUSDC");
        wethIs0 = address(weth) < address(usdc);
        (Currency c0, Currency c1) = wethIs0
            ? (Currency.wrap(address(weth)), Currency.wrap(address(usdc)))
            : (Currency.wrap(address(usdc)), Currency.wrap(address(weth)));
        key = PoolKey(c0, c1, 3000, 60, IHooks(address(0)));

        uint160 home = sqrtFor(3000);
        manager.initialize(key, home);

        PoolModifyLiquidityTest lp = new PoolModifyLiquidityTest(manager);
        weth.mint(address(this), 1_000_000 ether);
        usdc.mint(address(this), 1_000_000_000 ether);
        weth.approve(address(lp), type(uint256).max);
        usdc.approve(address(lp), type(uint256).max);
        lp.modifyLiquidity(key, ModifyLiquidityParams(-887220, 887220, 5_000 ether, 0), "");

        book = new PinfallBook{value: 1 ether}(manager, key, IPayable(payable(PROXY)));

        MockSystem sys = new MockSystem();
        vm.etch(SYSTEM, address(sys).code);
        reactive = new PinfallReactive(block.chainid, address(manager), PoolId.unwrap(key.toId()), address(book));
        book.setReactive(address(reactive));

        ring = new Ringmaster(manager, key, weth, usdc, home);
        weth.setMinter(address(ring), true);
        usdc.setMinter(address(ring), true);

        faucet = new PinfallFaucet(weth, usdc);
        weth.setMinter(address(faucet), true);
        usdc.setMinter(address(faucet), true);

        vm.recordLogs();
    }

    // ------------------------------------------------------------------ helpers
    /// @dev sqrtPriceX96 for "1 WETH = usdPerWeth USDC" in this pool's orientation.
    function sqrtFor(uint256 usdPerWeth) internal view returns (uint160) {
        return wethIs0
            ? uint160(Math.sqrt(usdPerWeth << 192))
            : uint160(Math.sqrt((uint256(1) << 192) / usdPerWeth));
    }

    function tickFor(uint256 usdPerWeth) internal view returns (int24) {
        return TickMath.getTickAtSqrtPrice(sqrtFor(usdPerWeth));
    }

    /// @dev Alice: "sell 2 mWETH if it stays under $2,910 for 3s, never below $2,400".
    function placeAliceStop(uint32 hold, uint256 floorUsd) internal returns (uint256 id) {
        vm.prank(address(faucet));
        weth.mint(alice, 10 ether);
        vm.startPrank(alice);
        weth.approve(address(book), type(uint256).max);
        // Selling WETH. WETH as token0: line is a lower tick. WETH as token1: line is a higher tick.
        id = book.placeStop(wethIs0, 2 ether, tickFor(2910), hold, sqrtFor(floorUsd));
        vm.stopPrank();
        pump();
    }

    /// @dev Deliver recorded logs to the reactive contract, then relay its callbacks the way
    ///      Reactive's callback proxy does, until nothing new happens.
    function pump() internal {
        for (uint256 round; round < 10; ++round) {
            Vm.Log[] memory logs = vm.getRecordedLogs();
            for (uint256 i; i < logs.length; ++i) {
                if (logs[i].emitter != address(manager) && logs[i].emitter != address(book)) continue;
                _deliver(_record(logs[i]));
            }
            if (!_relay() && logs.length == 0) return;
        }
    }

    function tick(uint256 n) internal {
        for (uint256 i; i < n; ++i) {
            vm.warp(block.timestamp + 1);
            vm.roll(block.number + 1);
            IReactive.LogRecord memory r;
            r.chainId = block.chainid;
            r.contractAddress = CRON_SOURCE;
            r.topic0 = CRON1;
            _deliver(r);
            pump();
        }
    }

    function _deliver(IReactive.LogRecord memory r) internal {
        vm.prank(SYSTEM);
        reactive.react(r);
    }

    function _record(Vm.Log memory l) internal view returns (IReactive.LogRecord memory r) {
        r.chainId = block.chainid;
        r.contractAddress = l.emitter;
        r.topic0 = l.topics.length > 0 ? uint256(l.topics[0]) : 0;
        r.topic1 = l.topics.length > 1 ? uint256(l.topics[1]) : 0;
        r.topic2 = l.topics.length > 2 ? uint256(l.topics[2]) : 0;
        r.topic3 = l.topics.length > 3 ? uint256(l.topics[3]) : 0;
        r.data = l.data;
        r.blockNumber = block.number;
    }

    function _relay() internal returns (bool any) {
        MockSystem.Req[] memory reqs = MockSystem(payable(SYSTEM)).drain();
        for (uint256 i; i < reqs.length; ++i) {
            bytes memory p = reqs[i].payload;
            address sender = address(reactive);
            assembly {
                mstore(add(p, 36), sender) // Reactive injects the requester's address as arg 1
            }
            vm.prank(PROXY);
            (bool ok,) = reqs[i].recipient.call{gas: reqs[i].gasLimit}(p);
            assertTrue(ok, "callback reverted");
            any = true;
        }
    }

    function status(uint256 id) internal view returns (PinfallBook.Status) {
        return book.getStop(id).status;
    }

    // ------------------------------------------------------------------ the story
    function test_WickDoesNotCount() public {
        uint256 id = placeAliceStop(3, 2400);

        ring.drop(800); // -8%: below the line
        pump();
        assertGt(book.getStop(id).armedAt, 0, "armed on the dip");

        tick(1); // one second down...
        ring.bounce(); // ...and back up: kick-out
        pump();
        assertEq(book.getStop(id).armedAt, 0, "kick-out disarms");

        tick(6);
        assertEq(uint8(status(id)), uint8(PinfallBook.Status.Open), "still in");
        assertEq(usdc.balanceOf(alice), 0, "nothing sold");
    }

    function test_DropThatHoldsSells() public {
        uint256 id = placeAliceStop(3, 2400);

        ring.drop(800);
        pump();
        uint256 armedAt = book.getStop(id).armedAt;
        assertGt(armedAt, 0);

        tick(2);
        assertEq(uint8(status(id)), uint8(PinfallBook.Status.Open), "not before the count");

        tick(3);
        assertEq(uint8(status(id)), uint8(PinfallBook.Status.Filled), "pinned");
        assertGe(block.timestamp, armedAt + 3, "held for the full count");
        assertGt(usdc.balanceOf(alice), 2 * 2400 ether, "sold above the floor");
        assertEq(weth.balanceOf(alice), 8 ether);
    }

    function test_AlreadyBelowWhenPlacedArmsRightAway() public {
        ring.drop(800);
        pump();
        uint256 id = placeAliceStop(2, 2400);
        assertGt(book.getStop(id).armedAt, 0, "arms from the tick in StopPlaced");
        tick(4);
        assertEq(uint8(status(id)), uint8(PinfallBook.Status.Filled));
    }

    function test_FloorIsNeverBroken() public {
        uint256 id = placeAliceStop(2, 2850); // floor just under the line
        ring.drop(2000); // -20%: far past the floor
        pump();
        tick(4);
        assertEq(uint8(status(id)), uint8(PinfallBook.Status.Cancelled), "floored, not sold");
        assertEq(weth.balanceOf(alice), 10 ether, "tokens returned");
        assertEq(usdc.balanceOf(alice), 0);
    }

    function test_CancelReturnsTokens() public {
        uint256 id = placeAliceStop(3, 2400);
        vm.prank(alice);
        book.cancelStop(id);
        assertEq(weth.balanceOf(alice), 10 ether);
        pump();
        assertEq(reactive.openCount(), 0, "reactive stops watching");
    }

    function test_OnlyTheProxyAndOurReactiveCanCall() public {
        uint256 id = placeAliceStop(3, 2400);
        vm.expectRevert();
        book.fire(address(reactive), id); // not the proxy

        vm.prank(PROXY);
        vm.expectRevert(abi.encodeWithSelector(PinfallBook.UnknownSender.selector, address(0xBAD)));
        book.fire(address(0xBAD), id); // proxy, but another reactive contract
    }

    function test_FireTooEarlyDoesNothing() public {
        uint256 id = placeAliceStop(10, 2400);
        ring.drop(800);
        pump();
        vm.prank(PROXY);
        book.fire(address(reactive), id);
        assertEq(uint8(status(id)), uint8(PinfallBook.Status.Open));
    }

    function test_ResetGoesHome() public {
        ring.drop(1500);
        ring.reset();
        (uint160 s,) = ring.price();
        assertApproxEqRel(s, sqrtFor(3000), 1e14);
    }

    function test_FaucetCooldown() public {
        vm.prank(alice);
        faucet.claim();
        assertEq(weth.balanceOf(alice), 5 ether);
        assertEq(usdc.balanceOf(alice), 15_000 ether);
        vm.prank(alice);
        vm.expectRevert();
        faucet.claim();
        vm.warp(block.timestamp + 1 hours);
        vm.prank(alice);
        faucet.claim();
        assertEq(weth.balanceOf(alice), 10 ether);
    }

    function test_RejectsBadStops() public {
        vm.startPrank(alice);
        vm.expectRevert(PinfallBook.BadAmount.selector);
        book.placeStop(wethIs0, 0, tickFor(2910), 3, sqrtFor(2400));
        vm.expectRevert(PinfallBook.BadHold.selector);
        book.placeStop(wethIs0, 1 ether, tickFor(2910), 0, sqrtFor(2400));
        vm.expectRevert(PinfallBook.BadFloor.selector);
        book.placeStop(wethIs0, 1 ether, tickFor(2910), 3, sqrtFor(2950)); // floor above the line
        vm.stopPrank();
    }
}
