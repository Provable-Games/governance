// The Game Account at runtime: connect or restore the Ethereum owner, derive the account, and
// execute governance writes the owner signs in their wallet. Loaded on demand by the connector,
// with the SDK and the Reown bridge, so none of it is in the first-paint bundle.
//
// Writes follow death-mountain-client's account-paid owner route (`executePlayerAction`, see its
// docs/game-account.md, "Owner-signed writes outside the session"): an ordinary V3 INVOKE the
// owner signs as EIP-712, priced first with the SDK's placeholder signature (which never opens
// the wallet), signed with a 1 fri tip at margins above the estimate, and paid from the account's
// STRK. No session keys, no paymaster. Before the wallet opens: an account that isn't deployed is
// refused (it's set up by playing Loot Survivor; the DAO never deploys it), a write that would
// revert is reported, and a fee bound the account's STRK can't cover is refused with the address
// to fund.
import {
  deriveAccountAddress,
  isAccountDeployed,
  OwnerSigner,
  ownerAccount,
  SessionAccountError,
} from "@provable-games/oz-session-account";
import {
  type Account,
  type AccountInterface,
  type AllowArray,
  type Call,
  RpcProvider,
  type UniversalDetails,
} from "starknet";

import { connectOwner, disconnectOwner, type OwnerConnection, restoreOwner, watchOwner } from "./bridge";
import { GAME_ACCOUNT_CHAIN_ID, GAME_ACCOUNT_RPC_URL, STRK_ADDRESS } from "./config";
import { GameAccountError } from "./errors";
import { planWrite } from "./plan";
import { markGameAccountDeployed, showGameAccountNotice } from "./store";

// Estimates arrive as the node gave them: `withMargins` adds the only padding.
const provider = new RpcProvider({ nodeUrl: GAME_ACCOUNT_RPC_URL, resourceBoundsOverhead: false });

export interface ConnectedGameAccount {
  owner: string;
  address: string;
  account: AccountInterface;
}

let stopWatching: (() => void) | undefined;

/**
 * "pick" opens the Ethereum wallet chooser; "restore" reuses the saved owner only if the wallet
 * still reports it connected, and opens nothing. `onLost` runs when the wallet disconnects or
 * switches to another address afterwards.
 */
export async function connectGameAccount(
  mode: "pick" | "restore",
  savedOwner: string | undefined,
  onLost: () => void,
): Promise<ConnectedGameAccount> {
  const connection =
    mode === "restore"
      ? savedOwner
        ? await restoreOwner(savedOwner)
        : undefined
      : await connectOwner();
  if (!connection)
    throw new GameAccountError("wallet-disconnected", "Your Ethereum wallet isn't connected.");
  const address = deriveAccountAddress(connection.owner);
  stopWatching?.();
  stopWatching = await watchOwner((owner) => {
    if (owner === connection.owner) return;
    stopWatching?.();
    stopWatching = undefined;
    onLost();
  });
  // Advisory, for the account menu; every write checks again.
  void isAccountDeployed(provider, address).then(
    (deployed) => markGameAccountDeployed(address, deployed),
    () => {},
  );
  return { owner: connection.owner, address, account: gameAccount(connection) };
}

export async function disconnectGameAccount(): Promise<void> {
  stopWatching?.();
  stopWatching = undefined;
  showGameAccountNotice(undefined);
  await disconnectOwner();
}

/** The owner's account, whose `execute` prices and checks the write before the wallet opens. */
function gameAccount(connection: OwnerConnection): Account {
  const signer = new OwnerSigner({
    wallet: connection.provider,
    owner: connection.owner,
    chainId: GAME_ACCOUNT_CHAIN_ID,
  });
  const account = ownerAccount(provider, signer);
  const execute = account.execute.bind(account);
  account.execute = (async (transactions: AllowArray<Call>, details: UniversalDetails = {}) => {
    const calls = [transactions].flat();
    const address = signer.account;
    const plan = await planWrite(
      address,
      {
        isDeployed: () => isAccountDeployed(provider, address),
        nonce: async () => BigInt(await provider.getNonceForAddress(address)),
        // The owner signer answers an estimate with a placeholder signature: no wallet prompt.
        estimate: (nonce, tip) => account.estimateInvokeFee(calls, { tip, nonce }),
        strkBalance: () => strkBalance(address),
      },
      showGameAccountNotice,
      (deployed) => markGameAccountDeployed(address, deployed),
    );
    showGameAccountNotice({ kind: "approve", maxFeeFri: plan.bound });
    try {
      return await execute(calls, {
        ...details,
        nonce: plan.nonce,
        resourceBounds: plan.resourceBounds,
        tip: plan.tip,
      });
    } catch (error) {
      throw friendlySigningError(error, connection.owner);
    } finally {
      showGameAccountNotice(undefined);
    }
  }) as Account["execute"];
  return account;
}

async function strkBalance(address: string): Promise<bigint> {
  const [low = "0x0", high = "0x0"] = await provider.callContract({
    contractAddress: STRK_ADDRESS,
    entrypoint: "balance_of",
    calldata: [address],
  });
  return BigInt(low) + (BigInt(high) << 128n);
}

function friendlySigningError(error: unknown, owner: string): unknown {
  if (error instanceof SessionAccountError) {
    if (error.code === "wallet-rejected")
      return new GameAccountError("unavailable", "You cancelled the request in your wallet.", {
        cause: error,
      });
    if (error.code === "owner-mismatch")
      return new GameAccountError(
        "wrong-wallet",
        `Your wallet signed with another address. Switch back to ${owner} in your wallet and try again.`,
        { cause: error },
      );
    if (error.code === "invalid-wallet-response")
      return new GameAccountError(
        "wrong-wallet",
        "Your wallet didn't return a usable signature. Smart-contract wallets can't sign for a Game Account.",
        { cause: error },
      );
  }
  return error;
}
