const API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:4000";

// Helper function to convert hex back to decimal string
export function hexToDecimal(hex: string): string {
  return BigInt(hex).toString();
}

/** An HTTP error from the governance API; `status` tells 404 from outages. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, endpoint: string) {
    super(
      status === 404
        ? "Not found"
        : `The governance API returned ${status} for ${endpoint}`,
    );
    this.name = "ApiError";
    this.status = status;
  }
}

export const isNotFound = (err: unknown) =>
  err instanceof ApiError && err.status === 404;

// Helper function to fetch from custom REST API
async function fetchAPI<T>(
  endpoint: string,
  params?: Record<string, string>
): Promise<T> {
  const url = new URL(endpoint, API_URL);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.append(key, value);
    });
  }

  const response = await fetch(url.toString(), {
    headers: {
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    throw new ApiError(response.status, endpoint);
  }

  return response.json();
}

// Row shapes returned by the governance REST API

export interface Proposal {
  event_id: string;
  proposal_id: string;
  proposer: string;
  vote_start: number;
  vote_end: number;
  description: string;
  proposal_id_hex: string;
  proposer_hex: string;
}

export interface ProposalCall {
  proposal_id: string;
  call_index: number;
  to_address: string;
  selector: string;
  calldata: string[];
  proposal_id_hex: string;
  to_address_hex: string;
  selector_hex: string;
}

export interface Vote {
  event_id: string;
  proposal_id: string;
  voter: string;
  support: number;
  weight: string;
  reason: string;
  params: string[] | null;
  weight_sortable: string;
  proposal_id_hex: string;
  voter_hex: string;
}

export interface ProposalQueued {
  event_id: string;
  proposal_id: string;
  eta_seconds: string;
  proposal_id_hex: string;
}

export interface ProposalExecuted {
  event_id: string;
  proposal_id: string;
  proposal_id_hex: string;
  transaction_hash: string;
  transaction_hash_hex: string;
  block_number: number;
  block_time: string;
}

export interface ProposalCanceled {
  event_id: string;
  proposal_id: string;
  proposal_id_hex: string;
}

interface DelegateRow {
  delegate: string;
  current_votes: string;
  delegate_hex: string;
}

/** A delegate as returned by getTopDelegates (API row plus decimal `votes`). */
export type TopDelegate = DelegateRow & {
  votes: string;
  last_updated: null;
};

// Governance Queries

export async function getProposals() {
  return fetchAPI<Proposal[]>("/api/governance/proposals");
}

export async function getProposalById(proposalId: string) {
  return fetchAPI<Proposal>(`/api/governance/proposals/${proposalId}`);
}

export async function getProposalCalls(proposalId: string) {
  return fetchAPI<ProposalCall[]>(`/api/governance/proposals/${proposalId}/calls`);
}

export async function getVotesForProposal(proposalId: string) {
  return fetchAPI<Vote[]>(`/api/governance/proposals/${proposalId}/votes`);
}

export async function getProposalQueued(proposalId: string) {
  try {
    return await fetchAPI<ProposalQueued>(`/api/governance/proposals/${proposalId}/queued`);
  } catch (err) {
    // 404 means the proposal hasn't been queued; anything else is an outage.
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function getProposalExecuted(proposalId: string) {
  try {
    return await fetchAPI<ProposalExecuted>(`/api/governance/proposals/${proposalId}/executed`);
  } catch (err) {
    // 404 means the proposal hasn't been executed; anything else is an outage.
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function getProposalCanceled(proposalId: string) {
  try {
    return await fetchAPI<ProposalCanceled>(`/api/governance/proposals/${proposalId}/canceled`);
  } catch (err) {
    // 404 means the proposal hasn't been canceled; anything else is an outage.
    if (isNotFound(err)) return null;
    throw err;
  }
}

/**
 * Every vote on every proposal in one request, or null when the API predates
 * the /votes endpoint (callers then fall back to per-proposal requests).
 */
export async function getAllVotes(): Promise<Vote[] | null> {
  try {
    return await fetchAPI<Vote[]>("/api/governance/votes");
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

/**
 * Execution info for every executed proposal in one request, or null when
 * the API predates the /executed endpoint.
 */
export async function getAllExecuted(): Promise<ProposalExecuted[] | null> {
  try {
    return await fetchAPI<ProposalExecuted[]>("/api/governance/executed");
  } catch (err) {
    if (isNotFound(err)) return null;
    throw err;
  }
}

export async function getVotesByVoter(voterAddress: string) {
  return fetchAPI<Vote[]>(`/api/governance/votes/address/${voterAddress}`);
}

export async function getCurrentDelegations() {
  // Note: This would return all delegations - not currently needed
  // Individual delegations can be fetched by address
  return [];
}

export async function getDelegationByAddress(address: string) {
  const result = await fetchAPI<{
    delegator: string;
    current_delegate: string | null;
    delegator_hex: string;
    current_delegate_hex: string | null;
  }>(`/api/governance/delegations/${address}`);

  // Map to old format for backwards compatibility
  return {
    delegator: result.delegator,
    delegate: result.current_delegate,
    last_updated: null,
  };
}

/** Every delegate holding at least one vote, sorted by voting power (desc). */
export async function getAllDelegates(minVotes: bigint = 10n ** 18n): Promise<TopDelegate[]> {
  const all = await fetchAPI<DelegateRow[]>("/api/governance/delegates");
  return all
    .filter((d) => BigInt(d.current_votes) >= minVotes)
    .map((d) => ({ ...d, votes: BigInt(d.current_votes).toString(), last_updated: null }))
    .sort((a, b) => (BigInt(b.votes) > BigInt(a.votes) ? 1 : BigInt(b.votes) < BigInt(a.votes) ? -1 : 0));
}

export async function getTopDelegates(limit: number = 10, offset: number = 0, minVotes: string = "1000000000000000000"): Promise<TopDelegate[]> {
  // The custom API returns all delegates sorted by current_votes desc
  // We'll filter client-side for now
  const allDelegates = await fetchAPI<DelegateRow[]>("/api/governance/delegates");

  // Filter by minVotes and apply pagination
  // Convert hex votes to decimal for comparison
  const filtered = allDelegates.filter(d => {
    // current_votes is in hex format: 0x0000...
    const votesDecimal = BigInt(d.current_votes);
    return votesDecimal >= BigInt(minVotes);
  });

  // Map to include votes field for backwards compatibility
  return filtered.slice(offset, offset + limit).map(d => ({
    ...d,
    votes: BigInt(d.current_votes).toString(), // Convert hex to decimal string
    last_updated: null, // Not available in new schema
  }));
}

export async function getDelegateVotingPower(delegateAddress: string) {
  const result = await fetchAPI<DelegateRow>(`/api/governance/delegates/${delegateAddress}`);

  // Map to old format for backwards compatibility
  return {
    delegate: result.delegate,
    votes: BigInt(result.current_votes).toString(), // Convert hex to decimal string
    last_updated: null,
  };
}

export async function getTotalDelegatedVotes() {
  const result = await fetchAPI<{
    total_votes: string;
  }>("/api/governance/stats/total-votes");

  return result.total_votes;
}
