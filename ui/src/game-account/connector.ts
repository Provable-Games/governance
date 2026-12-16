// The Game Account as a starknet-react connector. This shell is all the main bundle carries: the
// SDK, AppKit, wagmi and viem load from `runtime.ts` when the player picks the EVM row or a saved
// Game Account is restored on reload.
import { Connector } from "@starknet-react/core";
import type { AccountInterface } from "starknet";

import { GAME_ACCOUNT_CHAIN_ID, GAME_ACCOUNT_CONNECTOR_ID, isGameAccountEnabled } from "./config";
import { GameAccountError } from "./errors";
import {
  clearSavedGameAccountOwner,
  savedGameAccountOwner,
  saveGameAccountOwner,
  setGameAccountIdentity,
} from "./store";

// The Ethereum diamond, from the ethereum.org brand assets (`eth-diamond-black.svg`), filled for
// this dark UI, as death-mountain-client's chooser shows it. ethereum.org content is CC BY 4.0.
export const ETHEREUM_DIAMOND =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1920" fill="#ECEFE9"><path d="m959.8 730.9-539.8 245.4 539.8 319.1 539.9-319.1z" opacity=".6"/><path d="m420.2 976.3 539.8 319.1v-564.5-650.3z" opacity=".45"/><path d="m960 80.6v650.3 564.5l539.8-319.1z" opacity=".8"/><path d="m420 1078.7 539.8 760.7v-441.8z" opacity=".45"/><path d="m959.8 1397.6v441.8l540.2-760.7z" opacity=".8"/></svg>',
  );

const loadRuntime = () => import("./runtime");

interface ConnectorData {
  account?: string;
  chainId?: bigint;
}

export class GameAccountConnector extends Connector {
  #restoreNext = false;
  /** Set when the player picks a wallet while a silent restore is still loading. */
  #restoreCancelled = false;
  /** Picks (not restores) in progress: a losing restore must not tear down their connection. */
  #picking = 0;
  #account?: AccountInterface;

  get id() {
    return GAME_ACCOUNT_CONNECTOR_ID;
  }
  get name() {
    return "Game Account";
  }
  get icon() {
    return ETHEREUM_DIAMOND;
  }
  available() {
    return isGameAccountEnabled();
  }
  /** Whether a Game Account was connected in this browser before. */
  ready() {
    return Promise.resolve(savedGameAccountOwner() !== undefined);
  }

  /** The next `connect` restores the saved owner silently instead of opening the wallet chooser. */
  restoreNext() {
    this.#restoreNext = true;
    this.#restoreCancelled = false;
  }

  /**
   * The player chose a wallet, so a silent restore still in flight must not take over. A restore
   * can take seconds (the runtime chunk, then the EVM wallet), and when it resolved starknet-react
   * would switch to the Game Account over the wallet the player picked.
   */
  cancelRestore() {
    this.#restoreCancelled = true;
  }

  async connect(): Promise<ConnectorData> {
    const restore = this.#restoreNext;
    this.#restoreNext = false;
    if (!restore) this.#picking += 1;
    let connected: Awaited<ReturnType<Awaited<ReturnType<typeof loadRuntime>>["connectGameAccount"]>>;
    let runtime: Awaited<ReturnType<typeof loadRuntime>>;
    try {
      runtime = await loadRuntime();
      connected = await runtime.connectGameAccount(
        restore ? "restore" : "pick",
        savedGameAccountOwner(),
        () => this.#lost(),
      );
    } finally {
      if (!restore) this.#picking -= 1;
    }
    if (restore && this.#restoreCancelled) {
      // The player chose another wallet. Unless they chose this Game Account (a pick is connected
      // or still running), drop what the restore set up, its EVM connection and watcher and the
      // saved owner, so the next reload doesn't bring back the wallet they replaced.
      if (!this.#account && this.#picking === 0) {
        clearSavedGameAccountOwner();
        await runtime.disconnectGameAccount().catch(() => {});
      }
      // Throw before `connect` is emitted or returned, so starknet-react keeps the chosen wallet.
      throw new GameAccountError("unavailable", "Restore cancelled: another wallet was chosen.");
    }
    const { owner, address, account, connection } = connected;
    this.#account = account;
    saveGameAccountOwner(owner);
    setGameAccountIdentity({ owner, address, connection });
    const data = { account: address, chainId: BigInt(GAME_ACCOUNT_CHAIN_ID) };
    this.emit("connect", data);
    return data;
  }

  /** The Ethereum wallet disconnected or switched address: drop the Game Account with it. */
  #lost() {
    // Only a connected Game Account can be lost: a cancelled restore must not disconnect the wallet
    // the player chose instead.
    if (!this.#account) return;
    this.#account = undefined;
    setGameAccountIdentity(undefined);
    this.emit("disconnect");
  }

  async disconnect() {
    try {
      await this.release();
    } finally {
      this.emit("disconnect");
    }
  }

  /**
   * Another wallet took over: drop the Game Account (identity, EVM watcher and connection, saved
   * owner) without emitting `disconnect`, which would reach the wallet that replaced it.
   */
  async release() {
    this.#account = undefined;
    setGameAccountIdentity(undefined);
    clearSavedGameAccountOwner();
    await (await loadRuntime()).disconnectGameAccount();
  }

  account(): Promise<AccountInterface> {
    return this.#account
      ? Promise.resolve(this.#account)
      : Promise.reject(new GameAccountError("wallet-disconnected", "Game Account not connected."));
  }
  chainId() {
    return Promise.resolve(BigInt(GAME_ACCOUNT_CHAIN_ID));
  }
  request(): Promise<never> {
    return Promise.reject(new Error("Use your Ethereum wallet for Game Account actions."));
  }
}

/** The one instance, or undefined when the Game Account isn't configured. */
export const gameAccountConnector: GameAccountConnector | undefined = isGameAccountEnabled()
  ? new GameAccountConnector()
  : undefined;
