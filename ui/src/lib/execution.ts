import { Contract, hash, type Call } from "starknet";
import GOVERNOR_ABI from "@/lib/abis/governor";
import { GOVERNOR_ADDRESS } from "@/lib/constants";
import { rpc } from "@/lib/rpc";
import { bigintToHex } from "@/lib/utils";
import type { ProposalCall } from "@/lib/db";

/** Indexed proposal calls in the shape queue/execute expect. */
export function toGovernorCalls(calls: ProposalCall[]): Call[] {
  return [...calls]
    .sort((a, b) => a.call_index - b.call_index)
    .map((call) => ({
      contractAddress: bigintToHex(call.to_address),
      // The hook passes this through as the selector.
      entrypoint: bigintToHex(call.selector),
      calldata: call.calldata.map((d) => bigintToHex(d)),
    }));
}

/**
 * Hash of the proposal description as the governor computes it: the
 * serialized ByteArray (propose's calldata minus the empty calls array),
 * hashed with computeHashOnElements.
 */
export function descriptionHash(description: string): string {
  const governor = new Contract({
    abi: GOVERNOR_ABI,
    address: GOVERNOR_ADDRESS,
    providerOrAccount: rpc,
  });
  const populated = governor.populate("propose", [[], description]);
  const calldata = Array.isArray(populated.calldata) ? populated.calldata : [];
  return hash.computeHashOnElements(calldata.slice(1).map(String));
}
