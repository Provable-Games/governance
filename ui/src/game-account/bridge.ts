// The Ethereum side of the Game Account: Reown AppKit with its Wagmi 2 adapter, as
// death-mountain-client's `src/lootbag-account/wallet.ts` sets it up (AppKit 1.8.24, Ronin
// featured first, email/socials/swaps/onramp/analytics off, its own Wagmi storage namespace),
// without the Abstract Global Wallet, gas top-ups or remembered-wallet routing.
//
// This module is only reached through `runtime.ts`, which the connector imports on demand, so
// AppKit, wagmi and viem stay out of the first-paint bundle.
import type { Eip1193Provider } from "@provable-games/oz-session-account";
import { createAppKit } from "@reown/appkit";
import { mainnet, ronin } from "@reown/appkit/networks";
import { WagmiAdapter } from "@reown/appkit-adapter-wagmi";
import { createStorage, getAccount, getConnectorClient, watchAccount } from "@wagmi/core";

import { walletConnectProjectId } from "./config";
import { GameAccountError } from "./errors";

/** WalletGuide ids, featured in this order; the full directory stays available. */
const RONIN_WALLET_ID = "541d5dcd4ede02f3afaf75bf8e3e4c4f1fb09edb5fa6c4377ebf31c2785d9adf";
const METAMASK_WALLET_ID = "c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96";
const RABBY_WALLET_ID = "18388be9ac2d02726dbac9777c96efaac06d744b2f6d580fccdd4127a6d01fd1";
/**
 * The Abstract Global Wallet is a smart-contract wallet: its signatures don't recover to one
 * Ethereum key, so it can't own a Game Account. Out of scope here; excluded from the picker.
 */
const ABSTRACT_WALLET_ID = "26d3d9e7224a1eb49089aa5f03fb9f3b883e04050404594d980d4e1e74e1dbea";

/** Wagmi persists this bridge's connection under `${WALLET_STORAGE_KEY}.*`. */
const WALLET_STORAGE_KEY = "survivor-dao-game-account-wallet";
/** How long to wait for AppKit to restore a remembered wallet before deciding it's gone. */
const RECONNECT_SETTLE_MS = 5_000;

export interface OwnerConnection {
  /** Lower-case address of the connected Ethereum wallet. */
  owner: string;
  /** Raw EIP-1193 transport for the SDK's eth_signTypedData_v4 requests. */
  provider: Eip1193Provider;
}

type Bridge = Awaited<ReturnType<typeof initializeBridge>>;
let bridge: Promise<Bridge> | undefined;

async function initializeBridge() {
  const projectId = walletConnectProjectId();
  if (!projectId) throw new GameAccountError("unavailable", "Wallet connection is not configured.");
  // Mainnet first: the default. Signing never depends on the chain (the SDK's EIP-712 domain has
  // no Ethereum chain id). Ronin is listed because Ronin Wallet connects on Ronin.
  const networks = [mainnet, ronin] as [typeof mainnet, typeof ronin];
  const adapter = new WagmiAdapter({
    projectId,
    networks,
    ssr: false,
    storage: createStorage({ key: WALLET_STORAGE_KEY, storage: window.localStorage }),
  });
  const modal = createAppKit({
    adapters: [adapter],
    networks,
    projectId,
    metadata: {
      name: "Survivor DAO",
      description: "Vote and delegate with your Loot Survivor Game Account",
      url: window.location.origin,
      icons: [`${window.location.origin}/favicon-32.png`],
    },
    features: {
      analytics: false,
      email: false,
      socials: false,
      swaps: false,
      onramp: false,
      send: false,
    },
    featuredWalletIds: [RONIN_WALLET_ID, METAMASK_WALLET_ID, RABBY_WALLET_ID],
    excludeWalletIds: [ABSTRACT_WALLET_ID],
    allWallets: "SHOW",
    // Above the site's dialogs (z-50) and the Game Account notice.
    themeVariables: { "--w3m-z-index": 1000 },
    enableWalletConnect: true,
    enableEIP6963: true,
    // Any chain connects: signing never depends on it.
    allowUnsupportedChain: true,
  });
  await initialized(modal);
  return { config: adapter.wagmiConfig, modal };
}

function loadBridge(): Promise<Bridge> {
  bridge ??= initializeBridge().catch((error: unknown) => {
    bridge = undefined;
    throw error;
  });
  return bridge;
}

// AppKit reconnects a remembered wallet inside its async setup, after `createAppKit` returns.
// `ready()` also waits on Reown's cloud config, which has no timeout, so the wait is bounded.
async function initialized(modal: { ready(): Promise<void> }) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    modal.ready().catch(() => {}),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, RECONNECT_SETTLE_MS);
    }),
  ]);
  clearTimeout(timer);
}

/** Resolves once Wagmi is neither connecting nor reconnecting (or after the settle timeout). */
function settled({ config }: Bridge): Promise<void> {
  const pending = () => {
    const { status } = getAccount(config);
    return status === "reconnecting" || status === "connecting";
  };
  if (!pending()) return Promise.resolve();
  return new Promise((resolve) => {
    let unwatch = () => {};
    const done = () => {
      clearTimeout(timer);
      unwatch();
      resolve();
    };
    const timer = setTimeout(done, RECONNECT_SETTLE_MS);
    unwatch = watchAccount(config, {
      onChange: () => {
        if (!pending()) done();
      },
    });
  });
}

/**
 * The transport the SDK signs through. Each request asks Wagmi for the current connector client,
 * so it follows the wallet the player has connected; the SDK recovers every signature and refuses
 * one from any key but the owner. It forwards eth_signTypedData_v4 unchanged: no convenience
 * wrapper adds an Ethereum domain chain id to the SDK's typed data.
 */
function transport({ config }: Bridge): Eip1193Provider {
  return {
    request: async ({ method, params }) => {
      if (!getAccount(config).isConnected)
        throw new GameAccountError(
          "wallet-disconnected",
          "Your Ethereum wallet disconnected. Connect it again to continue.",
        );
      const client = await getConnectorClient(config);
      return client.transport.request({ method, params } as never);
    },
  };
}

/**
 * Sign-in: open AppKit and resolve with the wallet the player connects. Any wallet AppKit
 * restored first is dropped, so the player always picks.
 */
export async function connectOwner(): Promise<OwnerConnection> {
  const b = await loadBridge();
  const { config, modal } = b;
  await settled(b);
  if (getAccount(config).isConnected) await modal.disconnect("eip155");
  await modal.open({ view: "Connect" });
  let stop = () => {};
  try {
    await new Promise<void>((resolve, reject) => {
      stop = modal.subscribeState((state) => {
        if (state.open) return;
        // As in `restoreOwner`: while wagmi is still reconnecting, `isConnected` is true for a
        // cached address alone. Only a confirmed connection counts.
        if (getAccount(config).status === "connected") resolve();
        else reject(new GameAccountError("unavailable", "Wallet connection cancelled."));
      });
    });
  } finally {
    stop();
  }
  const { address, status } = getAccount(config);
  if (status !== "connected" || !address)
    throw new GameAccountError("unavailable", "No Ethereum wallet selected.");
  return { owner: address.toLowerCase(), provider: transport(b) };
}

/**
 * Reload: the same owner, without a prompt, only if the Ethereum wallet still reports it as
 * connected. Anything else resolves undefined and opens nothing.
 */
export async function restoreOwner(owner: string): Promise<OwnerConnection | undefined> {
  const b = await loadBridge();
  await settled(b);
  // `settled` also resolves on its timeout, and while wagmi is still reconnecting `isConnected` is
  // true for the cached address alone. Only a confirmed connection counts.
  const { address, status } = getAccount(b.config);
  if (status !== "connected" || address?.toLowerCase() !== owner.toLowerCase()) return undefined;
  return { owner: owner.toLowerCase(), provider: transport(b) };
}

/** Calls `onChange` with the connected Ethereum address (undefined when it disconnects). */
export async function watchOwner(onChange: (owner: string | undefined) => void) {
  const { config } = await loadBridge();
  return watchAccount(config, {
    onChange: (account) => {
      if (account.status === "reconnecting" || account.status === "connecting") return;
      onChange(account.isConnected ? account.address?.toLowerCase() : undefined);
    },
  });
}

export async function disconnectOwner(): Promise<void> {
  if (!bridge) return;
  const { modal } = await bridge;
  await modal.disconnect("eip155");
}
