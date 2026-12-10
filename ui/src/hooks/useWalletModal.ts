import { createContext, useContext } from "react";

export interface WalletModalContextValue {
  openWalletModal: () => void;
}

export const WalletModalContext = createContext<WalletModalContextValue>({
  openWalletModal: () => undefined,
});

/** Open the app-wide "Connect wallet" dialog from anywhere. */
export const useWalletModal = () => useContext(WalletModalContext);
