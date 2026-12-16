import { beforeEach, describe, expect, it } from "vitest";
import {
  gameAccountNotice,
  markGameAccountDeployed,
  isCurrentConnection,
  setGameAccountIdentity,
  showGameAccountNotice,
} from "./store";

const A = { owner: "0xaaaa", address: "0x0aaa", connection: Symbol("A") };
const B = { owner: "0xbbbb", address: "0x0bbb", connection: Symbol("B") };
const NEEDS_GAS = { kind: "needs-gas", address: A.address, neededFri: 2n, balanceFri: 1n } as const;

describe("Game Account store", () => {
  beforeEach(() => {
    setGameAccountIdentity(undefined);
    showGameAccountNotice(undefined);
  });

  it("knows which connection is live", () => {
    setGameAccountIdentity(A);
    expect(isCurrentConnection(A.connection)).toBe(true);
    expect(isCurrentConnection(B.connection)).toBe(false);
    setGameAccountIdentity(undefined);
    expect(isCurrentConnection(A.connection)).toBe(false);
  });

  it("treats a reconnect of the same owner as a new connection", () => {
    setGameAccountIdentity(A);
    setGameAccountIdentity(undefined);
    const again = { ...A, connection: Symbol("A again") };
    setGameAccountIdentity(again);
    expect(isCurrentConnection(A.connection)).toBe(false);
    expect(isCurrentConnection(again.connection)).toBe(true);
  });

  it("keeps the connection live when the account is marked deployed", () => {
    setGameAccountIdentity(A);
    markGameAccountDeployed(A.address, true);
    expect(isCurrentConnection(A.connection)).toBe(true);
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
