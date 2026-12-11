import { useMemo } from "react";
import { useGetUsernames } from "@/hooks/useGetUsernames";
import { normalizeAddress } from "@/lib/format";

/** Cartridge usernames for `addresses`, keyed by normalizeAddress(). */
export function useUsernames(addresses: string[]): Map<string, string> | undefined {
  const unique = useMemo(
    () => [...new Set(addresses.filter(Boolean).map(normalizeAddress))].sort(),
    [addresses],
  );
  const { usernames } = useGetUsernames(unique);
  return useMemo(() => {
    if (!usernames) return undefined;
    const out = new Map<string, string>();
    usernames.forEach((name, addr) => out.set(normalizeAddress(addr), name));
    return out;
  }, [usernames]);
}
