import { describe, expect, it } from "vitest";
import { descriptionHash, toGovernorCalls } from "@/lib/execution";
import { MAINNET_PROPOSALS } from "@/lib/__fixtures__/mainnet-proposals";

describe("descriptionHash", () => {
  it.each(MAINNET_PROPOSALS.map((p) => [p.proposalId.slice(0, 12), p] as const))(
    "matches the hash the mainnet governor accepted for %s",
    (_, p) => {
      expect(BigInt(descriptionHash(p.description))).toBe(BigInt(p.descriptionHash));
    },
  );

  it("changes when the description changes by one character", () => {
    const p = MAINNET_PROPOSALS[0];
    expect(BigInt(descriptionHash(`${p.description} `))).not.toBe(BigInt(p.descriptionHash));
  });
});

describe("toGovernorCalls", () => {
  it("orders calls by call_index and hex-encodes every field", () => {
    const calls = toGovernorCalls([
      {
        proposal_id: "1",
        call_index: 1,
        to_address: "255",
        selector: "16",
        calldata: ["1", "0x2"],
        proposal_id_hex: "",
        to_address_hex: "",
        selector_hex: "",
      },
      {
        proposal_id: "1",
        call_index: 0,
        to_address: "0x1",
        selector: "0x2",
        calldata: [],
        proposal_id_hex: "",
        to_address_hex: "",
        selector_hex: "",
      },
    ]);
    expect(calls).toEqual([
      { contractAddress: "0x1", entrypoint: "0x2", calldata: [] },
      { contractAddress: "0xff", entrypoint: "0x10", calldata: ["0x1", "0x2"] },
    ]);
  });
});
