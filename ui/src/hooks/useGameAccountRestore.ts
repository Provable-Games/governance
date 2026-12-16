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
// Once per page load. StrictMode runs mount effects twice in development; a second restore would
// find the flag already used and connect in "pick" mode, opening AppKit.
let restoreAttempted = false;

export function useGameAccountRestore() {
  const { connectAsync } = useConnect();
  const { status } = useAccount();
  useEffect(() => {
    const connector = gameAccountConnector;
    if (restoreAttempted || !connector || status !== "disconnected" || !savedGameAccountOwner()) return;
    restoreAttempted = true;
    connector.restoreNext();
    connectAsync({ connector }).catch(() => {
      // Not authorized any more: stay disconnected; Connect wallet offers it again.
    });
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
