import { describe, expect, it } from "vitest";
import { getDelegateProfile } from "@/lib/delegateProfiles";

describe("getDelegateProfile", () => {
  it("finds a profile whatever the address padding or case", () => {
    // As emitted in VoteCast keys: no leading zero.
    expect(getDelegateProfile("0x6f54416ab3202f6752ab16403d17f711c7e4386c12543e2bb52414d5b362c18")?.name).toBe("Await");
    expect(getDelegateProfile("0x06F54416AB3202F6752AB16403D17F711C7E4386C12543E2BB52414D5B362C18")?.avatar).toBe(
      "/avatars/await_avatar.jpg",
    );
  });

  it("returns undefined for an unknown address", () => {
    expect(getDelegateProfile("0x1234")).toBeUndefined();
  });

  it("names the DAO contracts and launch multisigs, padded or not", () => {
    expect(getDelegateProfile("0x41bb7729efa185f2cab327de0a668886302f1d4969e3edf504c4741648f858b")?.avatar).toBe(
      "/avatars/treasury.svg",
    );
    expect(getDelegateProfile("0x042dd777885ad2c116be96d4d634abc90a26a790ffb5871e037dd5ae7d2ec86b")?.name).toBe(
      "SURVIVOR token",
    );
    expect(getDelegateProfile("0x61a55ab9a4c739ab1d4e04a4f6628d51b8601de150d2ee46c7835c8da5964dd")?.name).toBe("Loot (launch multisig)");
  });
});
