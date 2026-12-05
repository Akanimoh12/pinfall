#!/usr/bin/env bash
# Installs the contract libraries at the exact commits Pinfall was built and tested with.
# Used when the repo came as a zip (no git submodules). In a git clone, `git submodule update --init --recursive` does the same.
set -euo pipefail
mkdir -p "$(dirname "$0")/../contracts/lib" && cd "$(dirname "$0")/../contracts/lib"
retry() { # flaky networks: try a command up to 3 times
  for i in 1 2 3; do "$@" && return 0; echo "  retry $i/3: $*" >&2; sleep 3; done
  return 1
}
get() { # name url commit · fetches only the pinned commit (no full history), fails loudly
  if [ -f "$1/.pinned" ] && [ "$(cat "$1/.pinned")" = "$3" ]; then echo "✓ $1"; return; fi
  rm -rf "$1"
  git init -q "$1"
  git -C "$1" remote add origin "$2"
  retry git -C "$1" fetch -q --depth 1 origin "$3"
  git -C "$1" checkout -q FETCH_HEAD
  retry git -C "$1" submodule update --init --recursive --depth 1 -q
  echo "$3" > "$1/.pinned"; echo "✓ $1 @ ${3:0:8}"
}
get forge-std              https://github.com/foundry-rs/forge-std                15b2df92a05d4d2f76a06653872fefb287e0e01c
get v4-core                https://github.com/Uniswap/v4-core                     bea7f6d1c11cd5dc4f0d5151ffa37a1c239feee6
get reactive-lib-omni      https://github.com/Reactive-Network/reactive-lib-omni  3ade0dcf1d27e67e5783ef807e73a1b9e0c0cce8
get openzeppelin-contracts https://github.com/OpenZeppelin/openzeppelin-contracts 69c8def5f222ff96f2b5beff05dfba996368aa79
