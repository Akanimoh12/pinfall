// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

// Compiles Uniswap's PoolManager (pinned to 0.8.26) so tests can deploy it with deployCode().
import {PoolManager} from "v4-core/src/PoolManager.sol";
