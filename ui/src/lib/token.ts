import { TOKEN_ADDRESS } from "@/lib/constants";
import { rpc } from "@/lib/rpc";

const u256 = (r: string[]) => BigInt(r[0] ?? 0) + (BigInt(r[1] ?? 0) << 128n);

function call(entrypoint: string, calldata: string[]) {
  return rpc.callContract({ contractAddress: TOKEN_ADDRESS, entrypoint, calldata });
}

export interface AccountTokenData {
  balance: bigint;
  votes: bigint;
  /** Address the account delegates to (0x0 when none). */
  delegate: string;
}

/** SURVIVOR balance, current voting power and delegate of `account`. */
export async function readAccountTokenData(account: string): Promise<AccountTokenData> {
  const [balance, votes, delegate] = await Promise.all([
    call("balance_of", [account]),
    call("get_votes", [account]),
    call("delegates", [account]),
  ]);
  return {
    balance: u256(balance),
    votes: u256(votes),
    delegate: `0x${BigInt(delegate[0] ?? 0).toString(16)}`,
  };
}

/** Fired after the account's delegation changes; readers re-fetch. */
export const ACCOUNT_REFRESH_EVENT = "gov:account-refresh";
export const refreshAccountData = () => window.dispatchEvent(new Event(ACCOUNT_REFRESH_EVENT));
