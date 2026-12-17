# Next Chapter Proposal: 50,000 USDC

This version is intentionally concise so it can fit onchain. Please [read the full proposal here](https://dao.lootsurvivor.io/proposals/next-chapter/).

## Summary

This proposal funds Provable Labs to build the next chapter of the Loot Survivor ecosystem: a persistent world built on Loot Survivor, and the open infrastructure that keeps it running without any single operator.

Cartridge is stepping back from parts of the stack Loot Survivor relies on, including the Controller wallet and its usernames. This proposal commits Provable Labs to replacing them with open, permissionless alternatives, and to shipping a new game that generates revenue for the DAO.

It funds four concrete deliverables:

1. **Loot Survivor MMO**, a persistent world with a permanent legacy and a player-run economy.
2. **Passkey and EVM accounts**, so players can sign in with a passkey or an existing EVM wallet, with recovery that needs no guardian.
3. **Survivor Name Registry**, an onchain naming system based on ENS.
4. **Open VRF**, verifiable randomness from enclaves that anyone can run and that Starknet can verify.

## What the last grant delivered

[TO FILL: one line each on the August commitments, including the dungeon migration, gas per game, Beasts V3, Arcade Account and the NFT AMM / Beast buyback pools. Link to each.]

## Deliverables

### 1. Loot Survivor MMO

A persistent adventurer in a shared world. Adventurers age as they gain XP and die permanently. Each death starts a new generation, which inherits everything the player stored: gold, items, materials, collected beasts and rift progress. *Your adventurer is mortal. Your legacy is permanent.*

- **Main area** with a storage house, marketplace, beast collection and a governance building where SURVIVOR holders vote on proposals.
- **Prehistoric Park**, two visits a day, explored for gold, items and 80 new collectable prehistoric beasts.
- **Rift Dungeon**, three entries a day, with endless levels that get harder as you go.
- **Books and spells**: a new book slot and 48 spells that add strategy without a new currency to manage.
- **Every player-owned asset is tradeable**, including adventurers, gold, potions, materials, items, books, beasts and skins. Player trades settle in SURVIVOR.

The game's numbers are settings, not constants, so they can be tuned in the open as players test them. The full design is public: [GAME_DESIGN.md](https://github.com/Provable-Games/lootsurvivor-mmo/blob/main/GAME_DESIGN.md).

### 2. Passkey and EVM accounts

An open-source Starknet account that players control with a passkey or an existing EVM wallet, with any number of signers. Recovery uses a player-held key and a delay the player configures, and the player can cancel a recovery from their other signers. It needs no guardian and no always-online co-signer. This replaces our dependence on Controller for sign-in.

### 3. Survivor Name Registry

An onchain name registry for Starknet, built from ENS's open-source design. Names are cheap to register and usable by any contract, so a player's name follows them across every Provable Games product and anyone else's.

### 4. Open VRF

A verifiable random function that runs inside a hardware enclave. The enclave proves on Starknet that it runs the exact published code, so anyone can register as a randomness provider without trust in the operator. Players choose a provider when they start, and the game remains playable if Provable Labs stops running one. [TO CONFIRM: a small pilot grant for two or three community operators.]

## Monetization and DAO alignment

- [TO DECIDE: share of MMO revenue (adventurer sales, marketplace fees) that goes to the DAO. On the call: "100%, or whatever percentage we want".]
- Player-to-player trades settle in SURVIVOR, which creates new demand for the token.
- The commitments in the Founder Funding Proposal remain in force: every Death Mountain dungeon Provable Labs creates directs at least 5% of revenue to SURVIVOR buybacks.
- [TO CONFIRM: Starknet Foundation support alongside this grant, and what it covers.]

## Treasury impact

The request is **50,000 USDC**. The DAO holds about **$110,000 [confirm live]** in liquid assets, plus about **$32,000** in Ekubo liquidity, about $15,000 of it in USDC. [TO FILL: share of the DAO's cash and the balance left after the grant.]

## Conflict disclosure

We intend to use our SURVIVOR allocation to vote in favor of this proposal. Based on previous participation, quorum is unlikely to be reached without our participation. We would not submit this proposal if we did not believe it was in the best interest of the DAO and the Loot Survivor community.

## Execution

One call: transfer **50,000 USDC** from the DAO treasury to the Provable Labs multisig `0x0248f76e72088853c3fE96CAd8F7f075c9e514B862A6e9a3D5957EA5522eBb6D`.
