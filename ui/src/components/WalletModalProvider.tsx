import { useMemo, useState, type ReactNode } from "react";
import { WalletModal } from "@/components/WalletModal";
import { WalletModalContext } from "@/hooks/useWalletModal";

export function WalletModalProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ openWalletModal: () => setOpen(true) }), []);
  return (
    <WalletModalContext.Provider value={value}>
      {children}
      <WalletModal open={open} onOpenChange={setOpen} />
    </WalletModalContext.Provider>
  );
}
