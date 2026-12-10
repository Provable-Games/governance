import { useState, useEffect, useCallback } from "react";
import { lookupAddresses } from "@cartridge/controller";

export const useGetUsernames = (addresses: string[]) => {
  const [usernames, setUsernames] = useState<Map<string, string> | undefined>(
    undefined
  );

  // Callers often pass a new array with the same contents (e.g. on every
  // poll), so key on the contents: usernames are only re-fetched when the
  // addresses actually change.
  const addressesKey = JSON.stringify(addresses);

  const fetchUsernames = useCallback(async () => {
    const addressList: string[] = JSON.parse(addressesKey);
    if (addressList.length === 0) return;
    const addressMap = await lookupAddresses(addressList);
    setUsernames(addressMap);
  }, [addressesKey]);

  useEffect(() => {
    fetchUsernames();
  }, [fetchUsernames]);

  return {
    usernames,
    refetch: fetchUsernames,
  };
};
