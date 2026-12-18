# Next Chapter Proposal: 50,000 USDC

This version is intentionally concise so it can fit onchain. Please [read the full proposal here](https://dao.lootsurvivor.io/proposals/next-chapter/).

## Summary

This proposal funds Provable Labs to build the next chapter of the Loot Survivor ecosystem: a persistent world built on Loot Survivor, and the open infrastructure that keeps it running without any single operator.

Cartridge is stepping back from parts of the stack Loot Survivor relies on, including the Controller wallet and its usernames. This proposal commits Provable Labs to replacing them with open, permissionless alternatives, and to shipping a new game that generates revenue for the DAO.

It funds four concrete deliverables:

1. **Loot Survivor Online**, a persistent world with a permanent legacy and a player-run economy.
2. **Passkey and EVM accounts**, so players can sign in with a passkey or an existing EVM wallet, with recovery that needs no guardian.
3. **Survivor Name Registry**, an onchain naming system based on ENS.
4. **Open Game Enclaves**, hardware enclaves anyone can run that play games without gas until they are saved, with verifiable randomness.

## What the last grant delivered

- **Dungeon migration: done.** Commit-reveal randomness replaced Cartridge's VRF on 29 August, and the paymaster is optional.
- **Gas: done, and beat the target.** A full game costs about **$0.065** in gas, about 68% below the $0.20 target and down from about $0.35 in August: $0.03 of gameplay (16 December) plus about $0.035 to settle the game.
- **Beasts V3: done.** 86,082 V2 Beasts were airdropped 1:1, and Beast Mode has minted V3 since 3 November.
- **Arcade Account: done.** It shipped as the Game Account, an EVM-controlled session account built on OpenZeppelin, live in Beast Mode and the Abstract dungeon, with v1.0.0 in external audit. Deliverable 2 extends it with passkeys.
- **NFT AMM: done.** A Sudoswap-style AMM with the 5% DAO royalty is live in the game's market.
- **Marketing: in progress.** Community dungeons ran with Ronkeverse and the Loot and Abstract dungeons. About 1,000 new accounts have played since August, taking the base from about 3,600 to about 4,600, behind the goal of 7,200 by February.

## Deliverables

### 1. Loot Survivor Online

A persistent adventurer. Each player plays their own instance of the world, with a shared social layer to see other players and trade. Players go straight into the new world; a larger open world follows as an expansion. Adventurers age as they gain XP and die permanently. Each death starts a new generation, which inherits everything the player stored: gold, items, materials, collected beasts and rift progress. *Your adventurer is mortal. Your legacy is permanent.*

- **Main area** with a storehouse that keeps items safe, a daily merchant, a market of instant swap pools, beast collection and a governance building where SURVIVOR holders vote on proposals.
- **Prehistoric Park**, two visits a day, explored for gold, items and 80 new collectable prehistoric beasts, at about 1.5 cents of gas per player a day.
- **Rift Dungeon**, three entries a day, with endless levels that get harder as you go, running on the open game enclaves so a run costs no gas until it is saved.
- **Books and spells**: a new book slot and 48 spells, each castable a set number of times per run, that add strategy without a new currency to manage.
- **Death and legacy**: a player buys their first adventurer once (price to be set, which also stops multi-account farming); later ones are free. At death the adventurer's gear, bag and potions are burned and its level resets; gold, stored items, materials, beasts and rift depth pass on.
- **Every player-owned asset is tradeable**, including adventurers, gold, potions, materials, items, books, beasts and skins. Trades run through instant swap pools priced in SURVIVOR, not an order book.

We intend to launch **Loot Survivor Online within the next three months**, with Prehistoric Park and the Rift, and to support it full time for the month after launch.

The game's numbers are settings, not constants, so they can be tuned in the open as players test them. A summary of how the game plays is in the full proposal.

### 2. Passkey and EVM accounts

An open-source Starknet account that players control with a passkey or an existing EVM wallet, with any number of signers. Recovery uses a player-held key and a delay the player configures, and the player can cancel a recovery from their other signers. It needs no guardian and no always-online co-signer. This replaces our dependence on Controller for sign-in.

### 3. Survivor Name Registry

An onchain name registry for Starknet, built from ENS's open-source design. Names are cheap to register and usable by any contract, so a player's name follows them across every Provable Games product and anyone else's.

### 4. Open Game Enclaves

Hardware enclaves that run a game's moves off chain and supply its randomness through a verifiable random function. The enclave proves on Starknet that it runs the exact published code, so anyone can register as a randomness provider without trust in the operator. Players choose a provider when they start, and the game remains playable if Provable Labs stops running one.

Enclaves take gas out of play. One proof backs the random seed for a whole game; every move is worked out from it without a transaction, and nothing touches the chain until the player saves. A single proof then confirms every move at once, so a game costs the same to settle however long it ran, and the world can scale without gas scaling with it. The Rift is the first place to use it.

## Monetization and DAO alignment

- **A free market, settled in SURVIVOR.** Every player-owned asset can be sold: adventurers, gold, potions, materials, weapons, armor, jewelry, books, beasts and skins. Each kind of asset trades in an instant pool priced in SURVIVOR, so every trade uses the token and prices float with supply and demand.
- **How the DAO earns, all in SURVIVOR:** a fee on every trade in every pool; the sales of each pool's starting stock, which the game mints and the DAO owns; and every first-adventurer sale. Gear lost at death is burned and gold spent at the merchant is gone, which keeps assets scarce.
- **100% of Loot Survivor Online revenue goes to Survivor DAO. Provable Labs takes none of it.**
- Use of funds: **about 90% team time** to build, launch and support Loot Survivor Online and the three pieces of infrastructure, including marketing, community work and a month of post-launch support; **about 10% a community budget** for contributors, prizes, launch rewards and the enclave operator pilot. None of it pays for ads or paid influencers; a later proposal can ask for an ad budget once data supports it.
- The commitments in the Founder Funding Proposal remain in force: every Death Mountain dungeon Provable Labs creates directs at least 5% of revenue to SURVIVOR buybacks.

## Treasury impact

The request is **50,000 USDC**, equal to **41% of the DAO's cash**. Liquid USDC reserves are **$120,698**, leaving **$70,698** after the grant. The DAO also provides about $31,000 of liquidity on Ekubo, $15,873 of it in USDC. Figures as of 17 December 2026.

**Paid in two parts:** this proposal transfers 25,000 USDC on execution. We will ask for the remaining 25,000 USDC in a short follow-up proposal once Loot Survivor Online is live on mainnet.

## Conflict disclosure

We intend to use our SURVIVOR allocation to vote in favor of this proposal. Based on previous participation, quorum is unlikely to be reached without our participation. We would not submit this proposal if we did not believe it was in the best interest of the DAO and the Loot Survivor community.

## Execution

One call: transfer **50,000 USDC** from the DAO treasury to the Provable Labs multisig `0x0248f76e72088853c3fE96CAd8F7f075c9e514B862A6e9a3D5957EA5522eBb6D`.
