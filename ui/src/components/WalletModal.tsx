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

interface WalletModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called instead of `onOpenChange(false)` once a wallet has connected. */
  onConnected?: () => void;
}

// Display names (unchanged from before the redesign).
const getConnectorName = (connector: Connector) => {
  const id = connector.id.toLowerCase();
  if (id.includes("argent")) return "Argent X";
  if (id.includes("braavos")) return "Braavos";
  return connector.name || connector.id;
};

const getConnectorIcon = (connector: Connector): string | undefined => {
  const icon = connector.icon as string | { dark?: string; light?: string } | undefined;
  if (!icon) return undefined;
  return typeof icon === "string" ? icon : icon.dark || icon.light;
};

export function WalletModal({ open, onOpenChange, onConnected }: WalletModalProps) {
  const { connectAsync, connectors } = useConnect();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleConnect = async (connector: Connector) => {
    setPending(connector.id);
    setError(null);
    try {
      await connectAsync({ connector });
      if (onConnected) onConnected();
      else onOpenChange(false);
    } catch (err) {
      console.error("Failed to connect wallet:", err);
      setError(
        connector.available()
          ? "The wallet didn't connect. Try again, or pick another wallet."
          : `${getConnectorName(connector)} isn't installed in this browser.`,
      );
    } finally {
      setPending(null);
    }
  };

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
          {connectors.map((connector) => {
            const icon = getConnectorIcon(connector);
            const available = connector.available();
            const busy = pending === connector.id;
            return (
              <li key={connector.id}>
                <button
                  type="button"
                  onClick={() => handleConnect(connector)}
                  disabled={pending !== null}
                  className={cn(
                    "flex min-h-14 w-full items-center gap-3 rounded-md border border-line-strong bg-surface px-4 py-3 text-left transition-colors duration-fast",
                    "hover:border-gold hover:bg-raised disabled:cursor-wait disabled:opacity-100",
                  )}
                >
                  {icon ? (
                    <img src={icon} alt="" className="h-8 w-8 shrink-0 rounded-md" />
                  ) : (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-raised">
                      <Wallet className="h-4 w-4 text-fg-2" aria-hidden="true" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-fg">
                      {getConnectorName(connector)}
                    </span>
                    <span
                      className={cn(
                        "block text-caption",
                        available ? "text-for" : "text-fg-3",
                      )}
                    >
                      {available ? "Detected" : "Not detected in this browser"}
                    </span>
                  </span>
                  {busy ? (
                    <Loader2 className="h-5 w-5 animate-spin text-fg-2" aria-label="Connecting" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-fg-3" aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        {connectors.length === 0 && (
          <p className="py-6 text-center text-body-sm text-fg-2">
            No Starknet wallets found. Install Argent X or Braavos, or use Controller.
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
