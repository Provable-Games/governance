import { useMemo, useState, type ReactNode } from "react";
import { WalletModal } from "@/components/WalletModal";
import { GameAccountNotice } from "@/components/GameAccountNotice";
import { WalletModalContext } from "@/hooks/useWalletModal";
import { useGameAccountRestore } from "@/hooks/useGameAccountRestore";

export function WalletModalProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ openWalletModal: () => setOpen(true) }), []);
  useGameAccountRestore();
  return (
    <WalletModalContext.Provider value={value}>
      {children}
      <WalletModal open={open} onOpenChange={setOpen} />
      <GameAccountNotice />
    </WalletModalContext.Provider>
  );
}
