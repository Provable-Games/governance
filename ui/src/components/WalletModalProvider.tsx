import { useMemo, useRef, useState, type ReactNode } from "react";
import { WalletModal } from "@/components/WalletModal";
import { GameAccountNotice } from "@/components/GameAccountNotice";
import { WalletModalContext } from "@/hooks/useWalletModal";
import { useGameAccountRestore } from "@/hooks/useGameAccountRestore";

export function WalletModalProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const onCancel = useRef<(() => void) | undefined>(undefined);
  const value = useMemo(
    () => ({
      openWalletModal: () => {
        onCancel.current = undefined;
        setOpen(true);
      },
      connectFor: (cancel: () => void) => {
        onCancel.current = cancel;
        setOpen(true);
      },
    }),
    [],
  );
  useGameAccountRestore();
  const dismiss = () => {
    const cancel = onCancel.current;
    onCancel.current = undefined;
    cancel?.();
  };
  return (
    <WalletModalContext.Provider value={value}>
      {children}
      <WalletModal
        open={open}
        onOpenChange={(o) => {
          if (o) return setOpen(true);
          setOpen(false);
          // A successful connect closes through onConnected instead, so this is a cancel.
          dismiss();
        }}
        onConnected={() => {
          onCancel.current = undefined;
          setOpen(false);
        }}
        onHandOff={() => setOpen(false)}
      />
      <GameAccountNotice />
    </WalletModalContext.Provider>
  );
}
