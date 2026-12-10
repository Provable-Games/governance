# Vendored OZ session account SDK

`oz-session-account.tgz` is `@provable-games/oz-session-account`, which is not on npm. These are
the same bytes death-mountain-client ships (`vendor/oz-session-account/oz-session-account.tgz` on
its `main`), copied unchanged:

SHA-256: `909dc179d7f5e7b14b7ba3a10a43536209f99e1ea3a004a0f96774bdaf834d20`

death-mountain-client's vendor README records the source: oz-session-account commit
`2e1196a1d9f44d4a74db9d7c469e9820d325ea98`, packed with `pnpm --dir packages/sdk pack`. The
package version (`0.0.0`) does not identify the contents; the digest does.

The SDK pins one account class (v1.0.9,
`0x5b73fb61b1d43327bf6bc8eb5ba1f83ae5ff8a798edcb575a04e6d6f365aed7`). A Game Account's address is
derived from that class and its Ethereum owner alone, so a different SDK build can give players a
different, empty address. `src/game-account/address.test.ts` hard-codes addresses derived with
death-mountain-client's copy and fails if this archive derives anything else.

Replace this archive only with the bytes death-mountain-client ships, update the digest here, and
regenerate `package-lock.json` (`npm install`). The SDK's peer is exactly starknet 10.6.8 or 10.8.0.
