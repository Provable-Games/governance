import { beforeEach, describe, expect, it } from "vitest";
import {
  gameAccountNotice,
  isConnectedGameAccount,
  setGameAccountIdentity,
  showGameAccountNotice,
} from "./store";

const A = { owner: "0xaaaa", address: "0x0aaa" };
const B = { owner: "0xbbbb", address: "0x0bbb" };
const NEEDS_GAS = { kind: "needs-gas", address: A.address, neededFri: 2n, balanceFri: 1n } as const;

describe("Game Account store", () => {
  beforeEach(() => {
    setGameAccountIdentity(undefined);
    showGameAccountNotice(undefined);
  });

  it("knows which account is connected, whatever the address padding", () => {
    setGameAccountIdentity(A);
    expect(isConnectedGameAccount("0xaaa")).toBe(true);
    expect(isConnectedGameAccount(B.address)).toBe(false);
    setGameAccountIdentity(undefined);
    expect(isConnectedGameAccount(A.address)).toBe(false);
  });

  it("drops a notice when another account connects or the account disconnects", () => {
    setGameAccountIdentity(A);
    showGameAccountNotice(NEEDS_GAS);
    setGameAccountIdentity(B);
    expect(gameAccountNotice()).toBeUndefined();

    setGameAccountIdentity(A);
    showGameAccountNotice(NEEDS_GAS);
    setGameAccountIdentity(undefined);
    expect(gameAccountNotice()).toBeUndefined();
  });

  it("keeps the notice when the same account is updated (e.g. marked deployed)", () => {
    setGameAccountIdentity(A);
    showGameAccountNotice(NEEDS_GAS);
    setGameAccountIdentity({ ...A, deployed: true });
    expect(gameAccountNotice()).toEqual(NEEDS_GAS);
  });
});
