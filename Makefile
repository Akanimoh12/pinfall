# Pinfall · one-command workflows. Run `make help`.
-include .env
export

FORGE := cd contracts && forge
UNI   := --rpc-url $(UNICHAIN_SEPOLIA_RPC)
RNK   := --rpc-url $(REACTIVE_RPC)

.PHONY: help install build test deploy-unichain deploy-reactive wire sync deploy verify fund-reactive status web web-build clean

help:
	@echo "make install          install contract + web dependencies"
	@echo "make test             run the end-to-end contract tests"
	@echo "make deploy           deploy everything (Unichain -> Lasna -> wire -> sync)"
	@echo "make verify           verify contracts on Sourcify (Unichain Sepolia + Lasna)"
	@echo "make status           print balances, debts and pool price"
	@echo "make web              run the app on http://localhost:3000"

install:
	(git rev-parse --git-dir >/dev/null 2>&1 && git submodule update --init --recursive) || bash scripts/install-libs.sh
	cd frontend && npm install

build:
	$(FORGE) build

test:
	$(FORGE) test -vv

deploy-unichain:
	$(FORGE) script script/DeployUnichain.s.sol $(UNI) --broadcast --slow

deploy-reactive:
	$(FORGE) script script/DeployReactive.s.sol $(RNK) --broadcast --slow

wire:
	$(FORGE) script script/Wire.s.sol $(UNI) --broadcast --slow

sync:
	node scripts/sync-deployments.mjs

deploy: deploy-unichain deploy-reactive wire sync
	@echo "\nPinfall is live. Addresses are in contracts/deployments/ and synced to the app + README."

verify:
	node scripts/verify.mjs

status:
	node scripts/status.mjs

web:
	cd frontend && npm run dev

web-build:
	cd frontend && npm run build

clean:
	$(FORGE) clean
