// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Script, console2} from "forge-std/Script.sol";
import {PinfallReactive} from "../src/PinfallReactive.sol";

/// @notice Step 2 of 3, on Reactive Lasna: the referee contract. It is funded with lREACT at deploy.
///   forge script script/DeployReactive.s.sol --rpc-url lasna --broadcast
contract DeployReactive is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        uint256 funding = vm.envOr("REACTIVE_FUNDING_WEI", uint256(2 ether)); // 2 lREACT

        string memory u = vm.readFile("./deployments/unichain-sepolia.json");
        uint256 originChainId = vm.parseJsonUint(u, ".chainId");
        address poolManager = vm.parseJsonAddress(u, ".poolManager");
        bytes32 poolId = vm.parseJsonBytes32(u, ".poolId");
        address book = vm.parseJsonAddress(u, ".book");

        vm.startBroadcast(pk);
        PinfallReactive reactive = new PinfallReactive{value: funding}(originChainId, poolManager, poolId, book);
        vm.stopBroadcast();

        string memory j = "lasna";
        vm.serializeUint(j, "chainId", block.chainid);
        string memory out = vm.serializeAddress(j, "reactive", address(reactive));
        vm.writeJson(out, "./deployments/lasna.json");

        console2.log("PinfallReactive", address(reactive));
        console2.log("Saved to deployments/lasna.json. Next: Wire on Unichain Sepolia.");
    }
}
