import { useState } from "react";
import { AlertTriangle, Check, Copy, Loader2, X } from "lucide-react";
import { formatStrk } from "@/game-account/fees";
import { showGameAccountNotice, useGameAccountNotice } from "@/game-account/store";
import { cn } from "@/lib/utils";

/**
 * The Game Account's one notice, pinned to the bottom of the screen: "Approve in your wallet"
 * while the wallet prompt is open (the wallet shows an EIP-712 code, not the call), or why a write
 * was refused before the wallet opened (needs STRK, or not set up yet) with the address to copy.
 */
export function GameAccountNotice() {
  const notice = useGameAccountNotice();
  if (!notice) return null;
  const approving = notice.kind === "approve";
  return (
    <div
      // Above dialogs (z-50) and clickable while one holds the page. Top on phones, where a
      // dialog's actions sit at the bottom; bottom from sm up.
      className="pointer-events-auto fixed inset-x-0 top-0 z-[60] flex justify-center px-4 pt-4 sm:bottom-0 sm:top-auto sm:pb-4 sm:pt-0"
      role={approving ? "status" : "alert"}
      aria-live="polite"
    >
      <div
        className={cn(
          "w-full max-w-md rounded-lg border bg-overlay p-4 shadow-e3",
          approving ? "border-gold/50" : "border-warn/50",
        )}
      >
        <div className="flex items-start gap-3">
          {approving ? (
            <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-gold" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warn" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            {notice.kind === "approve" && (
              <>
                <p className="text-body-sm font-semibold text-fg">Approve in your wallet</p>
                <p className="text-body-sm text-fg-2">
                  Your wallet shows a signing code, not the details of this transaction. Gas is
                  paid from your Game Account: at most {formatStrk(notice.maxFeeFri, "up")} STRK.
                </p>
              </>
            )}
            {notice.kind === "needs-gas" && (
              <>
                <p className="text-body-sm font-semibold text-fg">Your Game Account needs STRK for gas</p>
                <p className="text-body-sm text-fg-2">
                  This needs up to {formatStrk(notice.neededFri, "up")} STRK and the account has{" "}
                  {formatStrk(notice.balanceFri, "down")}. Send STRK on Starknet to your Game Account, then
                  try again. Nothing was signed.
                </p>
                <CopyAddress address={notice.address} />
              </>
            )}
            {notice.kind === "not-deployed" && (
              <>
                <p className="text-body-sm font-semibold text-fg">Your Game Account isn't set up yet</p>
                <p className="text-body-sm text-fg-2">
                  It's created the first time you play Loot Survivor with this wallet. Play once,
                  then come back to vote or delegate. Nothing was signed.
                </p>
                <CopyAddress address={notice.address} />
              </>
            )}
          </div>
          {!approving && (
            <button
              type="button"
              onClick={() => showGameAccountNotice(undefined)}
              className="-mr-1 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-fg-2 hover:bg-raised hover:text-fg"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function CopyAddress({ address }: { address: string }) {
  // "Copied" only after the clipboard accepted it: a funding address must never look copied when
  // the clipboard still holds something else.
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <div className="mt-2 flex items-center gap-2 rounded-md bg-bg/60 p-2">
      {/* select-all: one tap selects the whole address for a manual copy. */}
      <code className="min-w-0 flex-1 select-all break-all font-mono text-caption text-fg">{address}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            if (!navigator.clipboard) throw new Error("Clipboard unavailable");
            await navigator.clipboard.writeText(address);
            setState("copied");
            setTimeout(() => setState("idle"), 1500);
          } catch {
            setState("failed");
          }
        }}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-caption font-semibold text-fg hover:bg-raised"
      >
        {state === "copied" ? (
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span aria-live="polite">
          {state === "copied" ? "Copied" : state === "failed" ? "Couldn't copy: select it" : "Copy"}
        </span>
      </button>
    </div>
  );
}
