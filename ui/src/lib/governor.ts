import { GOVERNOR_ADDRESS } from "@/lib/constants";
import { rpc as provider } from "@/lib/rpc";

/**
 * Read-only governor queries straight from Starknet RPC. The shared provider
 * batches calls made in the same tick, so reading the state of every
 * proposal on the list page is a single HTTP request.
 */

/**
 * openzeppelin_governance::governor::interface::ProposalState, in ABI order.
 * The deployed governor's enum has seven variants (no `Expired`): the felt
 * returned by `state()` is the variant index.
 */
export const CHAIN_STATES = [
  "Pending",
  "Active",
  "Canceled",
  "Defeated",
  "Succeeded",
  "Queued",
  "Executed",
] as const;

export type ChainState = (typeof CHAIN_STATES)[number] | "Expired";

function call(entrypoint: string, calldata: string[] = []) {
  return provider.callContract({
    contractAddress: GOVERNOR_ADDRESS,
    entrypoint,
    calldata,
  });
}

export const u256 = (r: string[]) => BigInt(r[0] ?? 0) + (BigInt(r[1] ?? 0) << 128n);
const num = (r: string[]) => Number(BigInt(r[0] ?? 0));

export interface ProposalChainData {
  state: ChainState | null;
  /** Timepoint (unix seconds) votes are counted at. */
  snapshot: number | null;
  /** Voting closes at this timepoint (unix seconds). */
  deadline: number | null;
  /** Earliest execution time once queued (unix seconds), 0 if not queued. */
  eta: number | null;
  /** Votes needed (For + Abstain) at the snapshot, raw 18-decimal units. */
  quorum: bigint | null;
}

export function decodeState(r: string[]): ChainState | null {
  const i = num(r);
  return CHAIN_STATES[i] ?? null;
}

/**
 * State, timing and quorum for each proposal. All reads go out in one batch;
 * a failure for one field leaves it null rather than failing the page.
 */
export async function readProposalsChainData(
  ids: string[],
): Promise<Map<string, ProposalChainData>> {
  const settle = <T>(p: Promise<T>) =>
    p.then(
      (v) => v,
      () => null,
    );

  const firstPass = await Promise.all(
    ids.map((id) =>
      Promise.all([
        settle(call("state", [id]).then(decodeState)),
        settle(call("proposal_snapshot", [id]).then(num)),
        settle(call("proposal_deadline", [id]).then(num)),
        settle(call("proposal_eta", [id]).then(num)),
      ]),
    ),
  );

  const now = Math.floor(Date.now() / 1000);
  // quorum(timepoint) only works for past timepoints.
  const quorums = await Promise.all(
    firstPass.map(([, snapshot]) =>
      snapshot !== null && snapshot < now
        ? settle(call("quorum", [String(snapshot)]).then(u256))
        : Promise.resolve(null),
    ),
  );

  const out = new Map<string, ProposalChainData>();
  ids.forEach((id, i) => {
    const [state, snapshot, deadline, eta] = firstPass[i];
    out.set(id, { state, snapshot, deadline, eta, quorum: quorums[i] });
  });
  return out;
}

/** The governor's current state for one proposal (read right before an action). */
export async function readProposalState(id: string): Promise<ChainState | null> {
  return decodeState(await call("state", [id]));
}

export async function readProposalChainData(id: string): Promise<ProposalChainData> {
  const map = await readProposalsChainData([id]);
  return map.get(id)!;
}

export interface VoterChainData {
  hasVoted: boolean;
  /** Voting power at the proposal snapshot, raw units. */
  votingPower: bigint;
}

/** Whether `account` has voted on `id`, and its voting power at `snapshot`. */
export async function readVoterData(
  id: string,
  account: string,
  snapshot: number,
): Promise<VoterChainData> {
  const [voted, power] = await Promise.all([
    call("has_voted", [id, account]),
    call("get_votes", [account, String(snapshot)]),
  ]);
  return { hasVoted: num(voted) === 1, votingPower: u256(power) };
}

export interface GovernanceParams {
  votingDelay: number;
  votingPeriod: number;
  proposalThreshold: bigint;
  /** Quorum as a fraction of total supply, e.g. 0.3. */
  quorumFraction: number | null;
}

let paramsPromise: Promise<GovernanceParams> | null = null;

/** Governance settings, read once per page load. */
export function readGovernanceParams(): Promise<GovernanceParams> {
  if (!paramsPromise) {
    paramsPromise = Promise.all([
      call("voting_delay").then(num),
      call("voting_period").then(num),
      call("proposal_threshold").then(u256),
      call("current_quorum_numerator").then(u256).catch(() => null),
      call("quorum_denominator").then(u256).catch(() => null),
    ])
      .then(([votingDelay, votingPeriod, proposalThreshold, n, d]) => ({
        votingDelay,
        votingPeriod,
        proposalThreshold,
        quorumFraction: n !== null && d ? Number(n) / Number(d) : null,
      }))
      .catch((err) => {
        paramsPromise = null;
        throw err;
      });
  }
  return paramsPromise;
}
