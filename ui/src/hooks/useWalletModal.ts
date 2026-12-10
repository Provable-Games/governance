import { createContext, useContext } from "react";

export interface WalletModalContextValue {
  openWalletModal: () => void;
  /** Open the dialog for one action; `onCancel` runs if it is closed without connecting. */
  connectFor: (onCancel: () => void) => void;
}

export const WalletModalContext = createContext<WalletModalContextValue>({
  openWalletModal: () => undefined,
  connectFor: () => undefined,
});

/** Open the app-wide "Connect wallet" dialog from anywhere. */
export const useWalletModal = () => useContext(WalletModalContext);
