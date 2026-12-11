import { getDelegateProfile } from "@/lib/delegateProfiles";
import { normalizeAddress } from "@/lib/format";

/**
 * Display name for an address: Cartridge username first, then the
 * hard-coded delegate profile. `usernames` is keyed by normalizeAddress().
 */
export function resolveName(address: string, usernames?: Map<string, string>) {
  const profile = getDelegateProfile(address);
  const username = usernames?.get(normalizeAddress(address));
  return { name: username || profile?.name, profile };
}
