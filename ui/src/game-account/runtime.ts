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
} from "@provable-games/oz-session-account";
import {
  type Account,
  type AccountInterface,
  type AllowArray,
  type Call,
  type UniversalDetails,
} from "starknet";

import { connectOwner, disconnectOwner, type OwnerConnection, restoreOwner, watchOwner } from "./bridge";
import { GAME_ACCOUNT_CHAIN_ID, STRK_ADDRESS } from "./config";
import { GameAccountError } from "./errors";
import { u256FromLimbs } from "./fees";
import { createGameAccountProvider } from "./provider";
import { isCurrentConnection, markGameAccountDeployed, showGameAccountNotice } from "./store";
import { friendlySigningError, guardSignature, ownerWrite } from "./write";

// Every read, the estimate included, is at the pre-confirmed block (see provider.ts).
const provider = createGameAccountProvider();

export interface ConnectedGameAccount {
  owner: string;
  address: string;
  account: AccountInterface;
  /** This connection's token for the store: the account's writes are live only while it is. */
  connection: symbol;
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
  const token = Symbol("game-account-connection");
  return { owner: connection.owner, address, account: gameAccount(connection, token), connection: token };
}

export async function disconnectGameAccount(): Promise<void> {
  stopWatching?.();
  stopWatching = undefined;
  showGameAccountNotice(undefined);
  await disconnectOwner();
}

/** The owner's account, whose `execute` prices and checks the write before the wallet opens. */
function gameAccount(connection: OwnerConnection, token: symbol): Account {
  const signer = new OwnerSigner({
    wallet: connection.provider,
    owner: connection.owner,
    chainId: GAME_ACCOUNT_CHAIN_ID,
  });
  // starknet.js sends as soon as the signature returns: re-check the connection in between, so a
  // prompt answered after a disconnect or switch sends nothing, even once the same owner is back.
  const isCurrent = () => isCurrentConnection(token);
  guardSignature(signer, isCurrent);
  const account = ownerAccount(provider, signer);
  const execute = account.execute.bind(account);
  account.execute = ((transactions: AllowArray<Call>, details: UniversalDetails = {}) => {
    const calls = [transactions].flat();
    const address = signer.account;
    return ownerWrite(
      {
        address,
        reads: {
          isDeployed: () => isAccountDeployed(provider, address),
          nonce: async () => BigInt(await provider.getNonceForAddress(address)),
          // The owner signer answers an estimate with a placeholder signature: no wallet prompt.
          estimate: (nonce, tip) => account.estimateInvokeFee(calls, { tip, nonce }),
          strkBalance: () => strkBalance(address),
        },
        isCurrent,
        notify: showGameAccountNotice,
        markDeployed: (deployed) => markGameAccountDeployed(address, deployed),
        execute: (planned) => execute(calls, planned),
        mapError: (error) => friendlySigningError(error, connection.owner),
      },
      details,
    );
  }) as Account["execute"];
  return account;
}

async function strkBalance(address: string): Promise<bigint> {
  // A malformed reply throws here, and the plan reports it as "try again", never as a balance.
  return u256FromLimbs(
    await provider.callContract({
      contractAddress: STRK_ADDRESS,
      entrypoint: "balance_of",
      calldata: [address],
    }),
  );
}
