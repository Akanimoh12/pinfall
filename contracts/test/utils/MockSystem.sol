// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {ISystemContract} from "@reactive/src/interfaces/ISystemContract.sol";

/// @notice Stands in for Reactive's system contract (0x8888...) in local tests.
contract MockSystem {
    struct Req {
        uint256 chainId;
        address recipient;
        uint64 gasLimit;
        bytes payload;
    }

    Req[] internal _reqs;
    uint256 public subscriptions;

    function subscribe(uint256, address, uint256, uint256, uint256, uint256) external {
        subscriptions++;
    }

    function unsubscribe(uint256, address, uint256, uint256, uint256, uint256) external {
        if (subscriptions > 0) subscriptions--;
    }

    function requestCallbackV_1_0(ISystemContract.CallbackConfiguration_V_1_0 memory c) external {
        _reqs.push(Req(c.chainId, c.recipient, c.gasLimit, c.payload));
    }

    function requestCallback(ISystemContract.CallbackVersion, bytes memory) external {}

    function debt(address) external pure returns (uint256) {
        return 0;
    }

    receive() external payable {}

    function drain() external returns (Req[] memory out) {
        out = _reqs;
        delete _reqs;
    }
}
