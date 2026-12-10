import { useEffect } from "react";
import { useAccount, useConnect } from "@starknet-react/core";
import { gameAccountConnector } from "@/game-account/connector";
import { savedGameAccountOwner } from "@/game-account/store";

/**
 * On load, reconnect the Game Account this browser used last, without a prompt, if its Ethereum
 * wallet still reports the same owner as connected. With no saved Game Account this does nothing
 * and loads nothing; otherwise it loads the wallet bridge, as death-mountain-client's auto-login
 * does. A wallet that is locked or now on another address just leaves the site disconnected.
 */
export function useGameAccountRestore() {
  const { connectAsync } = useConnect();
  const { status } = useAccount();
  useEffect(() => {
    const connector = gameAccountConnector;
    if (!connector || status !== "disconnected" || !savedGameAccountOwner()) return;
    connector.restoreNext();
    connectAsync({ connector }).catch(() => {
      // Not authorized any more: stay disconnected; Connect wallet offers it again.
    });
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
