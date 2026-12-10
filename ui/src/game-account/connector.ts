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
  }

  async connect(): Promise<ConnectorData> {
    const restore = this.#restoreNext;
    this.#restoreNext = false;
    const runtime = await loadRuntime();
    const { owner, address, account } = await runtime.connectGameAccount(
      restore ? "restore" : "pick",
      savedGameAccountOwner(),
      () => this.#lost(),
    );
    this.#account = account;
    saveGameAccountOwner(owner);
    setGameAccountIdentity({ owner, address });
    const data = { account: address, chainId: BigInt(GAME_ACCOUNT_CHAIN_ID) };
    this.emit("connect", data);
    return data;
  }

  /** The Ethereum wallet disconnected or switched address: drop the Game Account with it. */
  #lost() {
    this.#account = undefined;
    setGameAccountIdentity(undefined);
    this.emit("disconnect");
  }

  async disconnect() {
    this.#account = undefined;
    setGameAccountIdentity(undefined);
    clearSavedGameAccountOwner();
    try {
      await (await loadRuntime()).disconnectGameAccount();
    } finally {
      this.emit("disconnect");
    }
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
