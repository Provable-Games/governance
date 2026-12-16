import { useState } from "react";
import { useConnect, type Connector } from "@starknet-react/core";
import { ChevronRight, Loader2, Wallet } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { GAME_ACCOUNT_CONNECTOR_ID } from "@/game-account/config";
import { ETHEREUM_DIAMOND, gameAccountConnector } from "@/game-account/connector";
import { chooserOrder } from "@/game-account/chooser";
import { clearSavedGameAccountOwner, gameAccountIdentity } from "@/game-account/store";

interface WalletModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called instead of `onOpenChange(false)` once a wallet has connected. */
  onConnected?: () => void;
  /**
   * Hides the dialog without cancelling, while another wallet UI (AppKit)
   * takes over. Defaults to `onOpenChange(false)`.
   */
  onHandOff?: () => void;
}

interface Presentation {
  name: string;
  detail: string;
  tag?: string;
  icon?: string;
}

const getConnectorIcon = (connector: Connector): string | undefined => {
  const icon = connector.icon as string | { dark?: string; light?: string } | undefined;
  if (!icon) return undefined;
  return typeof icon === "string" ? icon : icon.dark || icon.light;
};

const isGameAccount = (connector: Connector) => connector.id === GAME_ACCOUNT_CONNECTOR_ID;

function present(connector: Connector): Presentation {
  const id = connector.id.toLowerCase();
  const detected = connector.available() ? "Detected" : "Not detected in this browser";
  if (isGameAccount(connector))
    return {
      name: "EVM wallet",
      tag: "Game Account",
      detail: "Loot Survivor players: MetaMask, Ronin, Rabby and more",
      icon: ETHEREUM_DIAMOND,
    };
  if (id === "controller")
    return { name: "Controller", detail: "Cartridge passkey wallet", icon: getConnectorIcon(connector) };
  if (id.includes("argent"))
    return { name: "Ready", detail: `Formerly Argent X · ${detected}`, icon: getConnectorIcon(connector) };
  if (id.includes("braavos"))
    return { name: "Braavos", detail: detected, icon: getConnectorIcon(connector) };
  return { name: connector.name || connector.id, detail: detected, icon: getConnectorIcon(connector) };
}

const isCancel = (message: string) => /reject|denied|cancel|abort|closed/i.test(message);

export function WalletModal({ open, onOpenChange, onConnected, onHandOff }: WalletModalProps) {
  const { connectAsync, connectors } = useConnect();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleConnect = async (connector: Connector) => {
    const gameAccount = isGameAccount(connector);
    // A choice made here wins over a silent Game Account restore that hasn't finished.
    gameAccountConnector?.cancelRestore();
    setPending(connector.id);
    setError(null);
    // AppKit's modal can't take clicks or focus while this dialog holds them: hand over first.
    // Not a cancel: a caller waiting on connectFor must still get the connection.
    if (gameAccount) (onHandOff ?? (() => onOpenChange(false)))();
    try {
      await connectAsync({ connector });
      // starknet-react switches connectors without disconnecting the old one: a Game Account that
      // was connected (or restored while this dialog was open) would keep its identity, its EVM
      // watcher and its saved owner. Release it once the new wallet is in.
      // A Game Account only saved (restore pending or failed) is forgotten, so the next reload
      // doesn't bring it back; a restore still running cleans up its own connection.
      if (!gameAccount) {
        if (gameAccountIdentity()) void gameAccountConnector?.release().catch(() => {});
        else clearSavedGameAccountOwner();
      }
      if (onConnected) onConnected();
      else onOpenChange(false);
    } catch (err) {
      console.error("Failed to connect wallet:", err);
      const message = err instanceof Error ? err.message : String(err);
      if (gameAccount) {
        if (!isCancel(message)) {
          setError(`${message} Try again, or pick another wallet.`);
          onOpenChange(true);
        } else {
          // Cancelled in the EVM wallet: the dialog is already hidden, so report the cancel.
          onOpenChange(false);
        }
      } else {
        setError(
          connector.available()
            ? "The wallet didn't connect. Try again, or pick another wallet."
            : `${present(connector).name} isn't installed in this browser.`,
        );
      }
    } finally {
      setPending(null);
    }
  };

  const ordered = chooserOrder(connectors);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setError(null);
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-title text-fg">Connect wallet</DialogTitle>
          <DialogDescription className="text-body-sm text-fg-2">
            Connect to vote, delegate and create proposals. Reading proposals and the
            treasury doesn't need a wallet.
          </DialogDescription>
        </DialogHeader>

        <ul className="mt-2 space-y-2">
          {ordered.map((connector) => {
            const p = present(connector);
            const busy = pending === connector.id;
            const featured = isGameAccount(connector);
            return (
              <li key={connector.id}>
                <button
                  type="button"
                  onClick={() => handleConnect(connector)}
                  disabled={pending !== null}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-md border bg-surface px-4 py-3 text-left transition-colors duration-fast",
                    "hover:border-gold hover:bg-raised disabled:cursor-wait disabled:opacity-100",
                    featured ? "border-gold/60" : "border-line-strong",
                  )}
                >
                  {p.icon ? (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-raised">
                      <img src={p.icon} alt="" className={cn("rounded-md", featured ? "h-5 w-5" : "h-8 w-8")} />
                    </span>
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-raised">
                      <Wallet className="h-4 w-4 text-fg-2" aria-hidden="true" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-body font-semibold text-fg">{p.name}</span>
                      {p.tag && (
                        <span className="rounded-sm bg-gold/[0.14] px-1.5 text-caption font-semibold text-gold">
                          {p.tag}
                        </span>
                      )}
                    </span>
                    <span
                      className={cn(
                        "block text-caption",
                        p.detail.endsWith("Detected") ? "text-for" : "text-fg-3",
                      )}
                    >
                      {p.detail}
                    </span>
                  </span>
                  {busy ? (
                    <Loader2 className="h-5 w-5 shrink-0 animate-spin text-fg-2" aria-label="Connecting" />
                  ) : (
                    <ChevronRight className="h-5 w-5 shrink-0 text-fg-3" aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {connectors.length === 0 && (
          <p className="py-6 text-center text-body-sm text-fg-2">
            No Starknet wallets found. Install Ready or Braavos, or use Controller.
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-md border border-against/40 bg-against/[0.08] p-3 text-body-sm text-fg">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
