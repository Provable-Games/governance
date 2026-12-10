import { describe, expect, it } from "vitest";
import { chooserOrder } from "./chooser";
import { GAME_ACCOUNT_CONNECTOR_ID } from "./config";
import { revertReason } from "./errors";

describe("wallet chooser order", () => {
  it("puts the Game Account first, then Controller, then Ready and Braavos", () => {
    const registered = [
      { id: "argentX" },
      { id: "braavos" },
      { id: "controller" },
      { id: GAME_ACCOUNT_CONNECTOR_ID },
    ];
    expect(chooserOrder(registered).map((c) => c.id)).toEqual([
      GAME_ACCOUNT_CONNECTOR_ID,
      "controller",
      "argentX",
      "braavos",
    ]);
  });

  it("keeps working without the Game Account", () => {
    const registered = [{ id: "argentX" }, { id: "braavos" }, { id: "controller" }];
    expect(chooserOrder(registered).map((c) => c.id)).toEqual(["controller", "argentX", "braavos"]);
  });
});

describe("revertReason", () => {
  it("picks the contract's message out of a node error", () => {
    const error = new Error(
      "RPC: starknet_estimateFee ... Failure reason: (0x47... ('GOV: already voted'), 0x454e5452... ('ENTRYPOINT_FAILED'))",
    );
    expect(revertReason(error)).toBe("GOV: already voted");
  });
  it("is undefined when there is nothing readable", () => {
    expect(revertReason(new Error("Network error"))).toBeUndefined();
  });
});
