// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {Script, console2} from "forge-std/Script.sol";
import {PinfallBook} from "../src/PinfallBook.sol";

/// @notice Step 3 of 3, on Unichain Sepolia: let the book accept callbacks from our reactive contract.
///   forge script script/Wire.s.sol --rpc-url unichain_sepolia --broadcast
contract Wire is Script {
    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address book = vm.parseJsonAddress(vm.readFile("./deployments/unichain-sepolia.json"), ".book");
        address reactive = vm.parseJsonAddress(vm.readFile("./deployments/lasna.json"), ".reactive");

        vm.startBroadcast(pk);
        PinfallBook(payable(book)).setReactive(reactive);
        vm.stopBroadcast();

        console2.log("Book", book, "now trusts", reactive);
    }
}
