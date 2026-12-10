import { CLASS_HASH, deriveAccountAddress } from "@provable-games/oz-session-account";
import { hash } from "starknet";
import { describe, expect, it } from "vitest";

// Expected addresses were derived with death-mountain-client's own vendored SDK
// (origin/main vendor/oz-session-account/oz-session-account.tgz, sha256 909dc179…4d20), installed
// on its own beside starknet 10.6.8. A different SDK build that pins another account class gives
// players a different, empty address: these must never change.
const EXPECTED = {
  "0x1111111111111111111111111111111111111111":
    "0x068edebd53a30bb80e31555c4dfa6e01413b1d35ed7e741a0646d06b815fd0e2",
  "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045":
    "0x0556b711d797c7841267ef731946c6edf002cd2a426f98845a48d704630f0c29",
} as const;

describe("Game Account address", () => {
  it("pins the v1.0.9 account class death-mountain-client uses", () => {
    expect(CLASS_HASH).toBe("0x05b73fb61b1d43327bf6bc8eb5ba1f83ae5ff8a798edcb575a04e6d6f365aed7");
  });

  it.each(Object.entries(EXPECTED))("derives the game's address for %s", (owner, address) => {
    expect(deriveAccountAddress(owner)).toBe(address);
    // Checksummed or lower case, the same owner is the same account.
    expect(deriveAccountAddress(owner.toLowerCase())).toBe(address);
  });

  it("is the counterfactual address of [owner] under the pinned class", async () => {
    const { APP_SALT } = await import("@provable-games/oz-session-account");
    for (const [owner, address] of Object.entries(EXPECTED)) {
      const computed = hash.calculateContractAddressFromHash(APP_SALT, CLASS_HASH, [owner], 0);
      expect(BigInt(computed)).toBe(BigInt(address));
    }
  });
});
