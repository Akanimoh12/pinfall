// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Script, console2} from "forge-std/Script.sol";
import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {IHooks} from "v4-core/src/interfaces/IHooks.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {PoolId, PoolIdLibrary} from "v4-core/src/types/PoolId.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {ModifyLiquidityParams} from "v4-core/src/types/PoolOperation.sol";
import {PoolModifyLiquidityTest} from "v4-core/src/test/PoolModifyLiquidityTest.sol";
import {Math} from "@openzeppelin/contracts/utils/math/Math.sol";
import {IPayable} from "@reactive/src/interfaces/IPayable.sol";

import {MockToken} from "../src/tokens/MockToken.sol";
import {PinfallFaucet} from "../src/PinfallFaucet.sol";
import {PinfallBook} from "../src/PinfallBook.sol";
import {Ringmaster} from "../src/Ringmaster.sol";

/// @notice Step 1 of 3, on Unichain Sepolia: tokens, faucet, v4 pool + liquidity, book, ringmaster.
///   forge script script/DeployUnichain.s.sol --rpc-url unichain_sepolia --broadcast
contract DeployUnichain is Script {
    using PoolIdLibrary for PoolKey;

    // Official addresses on Unichain Sepolia (chain 1301)
    address constant POOL_MANAGER = 0x00B036B58a818B1BC34d502D3fE730Db729e62AC;
    address constant CALLBACK_PROXY = 0x775c9B990ADe401060B78D0e98684eEf8d2466C1;

    uint256 constant HOME_PRICE = 3000; // 1 mWETH = 3,000 mUSDC
    int24 constant MIN_TICK = -887220; // full range for tickSpacing 60
    int24 constant MAX_TICK = 887220;

    IPoolManager manager;
    address proxy;
    MockToken weth;
    MockToken usdc;
    bool wethIs0;
    PoolKey key;
    uint160 home;
    PoolModifyLiquidityTest lp;
    PinfallFaucet faucet;
    Ringmaster ring;
    PinfallBook book;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        manager = IPoolManager(vm.envOr("POOL_MANAGER", POOL_MANAGER));
        proxy = vm.envOr("CALLBACK_PROXY", CALLBACK_PROXY);
        uint256 bookFunding = vm.envOr("BOOK_FUNDING_WEI", uint256(0.02 ether));
        uint256 liquidity = vm.envOr("POOL_LIQUIDITY", uint256(5_000 ether));

        vm.startBroadcast(pk);

        weth = new MockToken("Pinfall Mock WETH", "mWETH");
        usdc = new MockToken("Pinfall Mock USDC", "mUSDC");
        wethIs0 = address(weth) < address(usdc);
        key = wethIs0
            ? PoolKey(Currency.wrap(address(weth)), Currency.wrap(address(usdc)), 3000, 60, IHooks(address(0)))
            : PoolKey(Currency.wrap(address(usdc)), Currency.wrap(address(weth)), 3000, 60, IHooks(address(0)));
        home = wethIs0
            ? uint160(Math.sqrt(HOME_PRICE << 192))
            : uint160(Math.sqrt((uint256(1) << 192) / HOME_PRICE));
        manager.initialize(key, home);

        lp = new PoolModifyLiquidityTest(manager);
        weth.mint(deployer, 1_000_000 ether);
        usdc.mint(deployer, 3_000_000_000 ether);
        weth.approve(address(lp), type(uint256).max);
        usdc.approve(address(lp), type(uint256).max);
        lp.modifyLiquidity(key, ModifyLiquidityParams(MIN_TICK, MAX_TICK, int256(liquidity), 0), "");

        faucet = new PinfallFaucet(weth, usdc);
        weth.setMinter(address(faucet), true);
        usdc.setMinter(address(faucet), true);

        ring = new Ringmaster(manager, key, weth, usdc, home);
        weth.setMinter(address(ring), true);
        usdc.setMinter(address(ring), true);

        book = new PinfallBook{value: bookFunding}(manager, key, IPayable(payable(proxy)));

        vm.stopBroadcast();
        _save();
    }

    function _save() internal {
        bytes32 poolId = PoolId.unwrap(key.toId());
        string memory j = "unichain";
        vm.serializeUint(j, "chainId", block.chainid);
        vm.serializeAddress(j, "poolManager", address(manager));
        vm.serializeAddress(j, "callbackProxy", proxy);
        vm.serializeAddress(j, "mWETH", address(weth));
        vm.serializeAddress(j, "mUSDC", address(usdc));
        vm.serializeBool(j, "wethIsToken0", wethIs0);
        vm.serializeBytes32(j, "poolId", poolId);
        vm.serializeUint(j, "fee", 3000);
        vm.serializeInt(j, "tickSpacing", 60);
        vm.serializeUint(j, "homeSqrtPriceX96", home);
        vm.serializeAddress(j, "liquidityRouter", address(lp));
        vm.serializeAddress(j, "faucet", address(faucet));
        vm.serializeAddress(j, "ringmaster", address(ring));
        vm.serializeUint(j, "deployBlock", block.number);
        string memory out = vm.serializeAddress(j, "book", address(book));
        vm.writeJson(out, "./deployments/unichain-sepolia.json");

        console2.log("mWETH        ", address(weth));
        console2.log("mUSDC        ", address(usdc));
        console2.log("Faucet       ", address(faucet));
        console2.log("Ringmaster   ", address(ring));
        console2.log("PinfallBook  ", address(book));
        console2.log("PoolId");
        console2.logBytes32(poolId);
        console2.log("Saved to deployments/unichain-sepolia.json. Next: DeployReactive on Lasna.");
    }
}
