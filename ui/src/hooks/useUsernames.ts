import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { lookupAddresses } from "@cartridge/controller";
import { normalizeAddress } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";

// normalizeAddress(address) -> Cartridge username, or null when it has none.
// Cartridge's own cache forgets addresses without a username, so without
// this every page asked about them again.
const known = new Map<string, string | null>();

async function lookup(addresses: string[]): Promise<Map<string, string>> {
  const missing = addresses.filter((a) => !known.has(a));
  if (missing.length > 0) {
    const found = await lookupAddresses(missing);
    const byAddress = new Map<string, string>();
    found.forEach((name, addr) => byAddress.set(normalizeAddress(addr), name));
    missing.forEach((a) => known.set(a, byAddress.get(a) ?? null));
  }
  const out = new Map<string, string>();
  addresses.forEach((a) => {
    const name = known.get(a);
    if (name) out.set(a, name);
  });
  return out;
}

/**
 * Cartridge usernames for `addresses`, keyed by normalizeAddress().
 * Undefined until the first lookup finishes. Each address is looked up at
 * most once per page load.
 */
export function useUsernames(addresses: string[]): Map<string, string> | undefined {
  const unique = useMemo(
    () => [...new Set(addresses.filter(Boolean).map(normalizeAddress))].sort(),
    [addresses],
  );
  const { data } = useQuery(
    {
      queryKey: ["usernames", unique],
      queryFn: () => lookup(unique),
      enabled: unique.length > 0,
      staleTime: Infinity,
      placeholderData: (prev) => prev,
    },
    queryClient,
  );
  return data;
}
