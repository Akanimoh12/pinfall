// SPDX-License-Identifier: MIT
pragma solidity ^0.8.29;

import {IPoolManager} from "v4-core/src/interfaces/IPoolManager.sol";
import {IUnlockCallback} from "v4-core/src/interfaces/callback/IUnlockCallback.sol";
import {PoolKey} from "v4-core/src/types/PoolKey.sol";
import {Currency} from "v4-core/src/types/Currency.sol";
import {BalanceDelta} from "v4-core/src/types/BalanceDelta.sol";
import {SwapParams} from "v4-core/src/types/PoolOperation.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title V4Swapper
/// @notice Minimal exact-input swap helper for Uniswap v4. The inheriting contract pays the input
///         from its own balance and the output goes straight to `recipient`.
/// @dev A price limit makes the swap stop early. Only the input actually used is paid, so callers
///      can refund the rest.
abstract contract V4Swapper is IUnlockCallback {
    using SafeERC20 for IERC20;

    error NotPoolManager();

    IPoolManager public immutable poolManager;

    struct SwapJob {
        PoolKey key;
        bool zeroForOne;
        uint256 amountIn;
        uint160 sqrtPriceLimitX96;
        address recipient;
    }

    constructor(IPoolManager poolManager_) {
        poolManager = poolManager_;
    }

    /// @return spent Input taken from this contract.
    /// @return received Output sent to the recipient.
    function _swapExactIn(SwapJob memory job) internal returns (uint256 spent, uint256 received) {
        bytes memory result = poolManager.unlock(abi.encode(job));
        (spent, received) = abi.decode(result, (uint256, uint256));
    }

    /// @inheritdoc IUnlockCallback
    function unlockCallback(bytes calldata data) external returns (bytes memory) {
        if (msg.sender != address(poolManager)) revert NotPoolManager();
        SwapJob memory job = abi.decode(data, (SwapJob));

        BalanceDelta delta = poolManager.swap(
            job.key,
            SwapParams({
                zeroForOne: job.zeroForOne,
                amountSpecified: -int256(job.amountIn),
                sqrtPriceLimitX96: job.sqrtPriceLimitX96
            }),
            ""
        );

        (Currency cIn, Currency cOut, int128 dIn, int128 dOut) = job.zeroForOne
            ? (job.key.currency0, job.key.currency1, delta.amount0(), delta.amount1())
            : (job.key.currency1, job.key.currency0, delta.amount1(), delta.amount0());

        uint256 spent = dIn < 0 ? uint256(uint128(-dIn)) : 0;
        uint256 received = dOut > 0 ? uint256(uint128(dOut)) : 0;

        if (spent > 0) {
            poolManager.sync(cIn);
            IERC20(Currency.unwrap(cIn)).safeTransfer(address(poolManager), spent);
            poolManager.settle();
        }
        if (received > 0) {
            poolManager.take(cOut, job.recipient, received);
        }
        return abi.encode(spent, received);
    }
}
