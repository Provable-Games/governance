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
});
