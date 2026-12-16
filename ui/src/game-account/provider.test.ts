import { describe, expect, it } from "vitest";
import { Account, Signer } from "starknet";

import { createGameAccountProvider } from "./provider";

const ESTIMATE = {
  l1_gas_consumed: "0x1",
  l1_gas_price: "0x1",
  l2_gas_consumed: "0x1",
  l2_gas_price: "0x1",
  l1_data_gas_consumed: "0x1",
  l1_data_gas_price: "0x1",
  overall_fee: "0x3",
  unit: "FRI",
};

describe("createGameAccountProvider", () => {
  it("reads the nonce, estimate, balance and deployment at the same (pre-confirmed) block", async () => {
    const requests: { method: string; block: unknown }[] = [];
    const baseFetch = (async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      requests.push({ method: body.method, block: body.params?.block_id });
      const result =
        body.method === "starknet_chainId"
          ? "0x534e5f4d41494e"
          : body.method === "starknet_estimateFee"
            ? [ESTIMATE]
            : body.method === "starknet_call"
              ? ["0x0", "0x0"]
              : "0x0";
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: body.id, result }));
    }) as typeof fetch;
    const provider = createGameAccountProvider({ nodeUrl: "http://rpc.test", baseFetch });
    const account = new Account({ provider, address: "0x123", signer: new Signer("0x1") });

    await provider.getNonceForAddress("0x123");
    await account.estimateInvokeFee([{ contractAddress: "0x1", entrypoint: "f", calldata: [] }], {
      nonce: 5n,
      tip: 1n,
    });
    await provider.callContract({ contractAddress: "0x1", entrypoint: "balance_of", calldata: ["0x123"] });
    await provider.getClassHashAt("0x123");

    const reads = requests.filter((request) => request.method !== "starknet_chainId");
    expect(reads.map((request) => request.method)).toEqual(
      expect.arrayContaining(["starknet_getNonce", "starknet_estimateFee", "starknet_call", "starknet_getClassHashAt"]),
    );
    for (const request of reads) expect(request.block).toBe("pre_confirmed");
  });
});
