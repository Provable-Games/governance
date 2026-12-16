import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake runtime whose connection the test resolves by hand, to recreate a slow silent restore.
const runtime = vi.hoisted(() => ({
  pending: [] as Array<{ resolve: (v: unknown) => void; onLost: () => void }>,
  connectGameAccount: vi.fn(),
  disconnectGameAccount: vi.fn(async () => {}),
}));
vi.mock("./runtime", () => ({
  connectGameAccount: runtime.connectGameAccount,
  disconnectGameAccount: runtime.disconnectGameAccount,
}));
vi.mock("./config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./config")>()),
  isGameAccountEnabled: () => true,
}));
vi.mock("./store", () => ({
  savedGameAccountOwner: () => "0xowner",
  saveGameAccountOwner: vi.fn(),
  clearSavedGameAccountOwner: vi.fn(),
  setGameAccountIdentity: vi.fn(),
}));

import { GameAccountConnector } from "./connector";
import { GameAccountError } from "./errors";
import { clearSavedGameAccountOwner, saveGameAccountOwner, setGameAccountIdentity } from "./store";

const CONNECTED = {
  owner: "0xowner",
  address: "0x0abc",
  account: { address: "0x0abc" },
  connection: Symbol("connection"),
};

/** Starts a connect and waits until it is parked inside the fake runtime. */
async function startConnect(connector: GameAccountConnector) {
  const result = connector.connect();
  await vi.waitFor(() => expect(runtime.pending.length).toBeGreaterThan(0));
  return { result, call: runtime.pending.shift()! };
}

describe("GameAccountConnector silent restore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runtime.pending = [];
    runtime.connectGameAccount.mockImplementation(
      (_mode: string, _owner: string, onLost: () => void) =>
        new Promise((resolve) => runtime.pending.push({ resolve, onLost })),
    );
  });

  it("connects when nothing else was chosen", async () => {
    const connector = new GameAccountConnector();
    const onConnect = vi.fn();
    connector.on("connect", onConnect);
    connector.restoreNext();
    const { result, call } = await startConnect(connector);
    expect(runtime.connectGameAccount).toHaveBeenCalledWith("restore", "0xowner", expect.any(Function));

    call.resolve(CONNECTED);

    await expect(result).resolves.toMatchObject({ account: "0x0abc" });
    expect(onConnect).toHaveBeenCalledOnce();
    // The store gets this connection's own token, which the account's writes check.
    expect(setGameAccountIdentity).toHaveBeenLastCalledWith({
      owner: "0xowner",
      address: "0x0abc",
      connection: CONNECTED.connection,
    });
  });

  it("gives way when the player picks a wallet before the restore finishes", async () => {
    const connector = new GameAccountConnector();
    const onConnect = vi.fn();
    const onDisconnect = vi.fn();
    connector.on("connect", onConnect);
    connector.on("disconnect", onDisconnect);
    connector.restoreNext();
    const { result, call } = await startConnect(connector);

    connector.cancelRestore();
    call.resolve(CONNECTED);

    const error = await result.then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(GameAccountError);
    expect(onConnect).not.toHaveBeenCalled();
    expect(saveGameAccountOwner).not.toHaveBeenCalled();
    expect(setGameAccountIdentity).not.toHaveBeenCalled();
    await expect(connector.account()).rejects.toBeInstanceOf(GameAccountError);
    // What the losing restore set up is torn down, so the next reload doesn't restore it.
    expect(clearSavedGameAccountOwner).toHaveBeenCalled();
    expect(runtime.disconnectGameAccount).toHaveBeenCalled();

    // The abandoned EVM connection later dropping must not disconnect the chosen wallet.
    call.onLost();
    expect(onDisconnect).not.toHaveBeenCalled();
  });

  it("lets the player pick the Game Account itself while a restore is in flight", async () => {
    const connector = new GameAccountConnector();
    connector.restoreNext();
    const restore = await startConnect(connector);

    // The chooser cancels the restore for any pick, this one included.
    connector.cancelRestore();
    const pick = await startConnect(connector);
    expect(runtime.connectGameAccount).toHaveBeenLastCalledWith("pick", "0xowner", expect.any(Function));

    pick.call.resolve(CONNECTED);
    await expect(pick.result).resolves.toMatchObject({ account: "0x0abc" });
    restore.call.resolve(CONNECTED);
    await expect(restore.result).rejects.toBeInstanceOf(GameAccountError);
    // The losing restore leaves the picked connection in place.
    await expect(connector.account()).resolves.toMatchObject({ address: "0x0abc" });
    // The picked Game Account keeps its connection and saved owner.
    expect(runtime.disconnectGameAccount).not.toHaveBeenCalled();
    expect(clearSavedGameAccountOwner).not.toHaveBeenCalled();
  });

  it("doesn't tear down a Game Account pick that is still running when a restore loses", async () => {
    const connector = new GameAccountConnector();
    connector.restoreNext();
    const restore = await startConnect(connector);
    connector.cancelRestore();
    const pick = await startConnect(connector);

    restore.call.resolve(CONNECTED);
    await expect(restore.result).rejects.toBeInstanceOf(GameAccountError);
    expect(runtime.disconnectGameAccount).not.toHaveBeenCalled();

    pick.call.resolve(CONNECTED);
    await expect(pick.result).resolves.toMatchObject({ account: "0x0abc" });
  });

  it("drops a connected Game Account when its EVM wallet goes away", async () => {
    const connector = new GameAccountConnector();
    const onDisconnect = vi.fn();
    connector.on("disconnect", onDisconnect);
    const { result, call } = await startConnect(connector);
    call.resolve(CONNECTED);
    await result;

    call.onLost();

    expect(onDisconnect).toHaveBeenCalledOnce();
    await expect(connector.account()).rejects.toBeInstanceOf(GameAccountError);
  });
});

describe("GameAccountConnector when another wallet takes over", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runtime.pending = [];
    runtime.connectGameAccount.mockImplementation(
      (_mode: string, _owner: string, onLost: () => void) =>
        new Promise((resolve) => runtime.pending.push({ resolve, onLost })),
    );
  });

  it("release drops everything but emits no disconnect for the new wallet to hear", async () => {
    const connector = new GameAccountConnector();
    const onDisconnect = vi.fn();
    connector.on("disconnect", onDisconnect);
    const { result, call } = await startConnect(connector);
    call.resolve(CONNECTED);
    await result;

    await connector.release();

    expect(onDisconnect).not.toHaveBeenCalled();
    expect(setGameAccountIdentity).toHaveBeenLastCalledWith(undefined);
    expect(clearSavedGameAccountOwner).toHaveBeenCalled();
    expect(runtime.disconnectGameAccount).toHaveBeenCalled();
    await expect(connector.account()).rejects.toBeInstanceOf(GameAccountError);
  });

  it("disconnect still tells starknet-react", async () => {
    const connector = new GameAccountConnector();
    const onDisconnect = vi.fn();
    connector.on("disconnect", onDisconnect);
    await connector.disconnect();
    expect(onDisconnect).toHaveBeenCalledOnce();
    expect(clearSavedGameAccountOwner).toHaveBeenCalled();
  });
});
