import { lazy } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { Proposals } from "@/pages/Proposals";
import { NotFound } from "@/pages/NotFound";
import { WalletModalProvider } from "@/components/WalletModalProvider";
import {
  StarknetConfig,
  jsonRpcProvider,
  voyager,
  Connector,
  InjectedConnector,
} from "@starknet-react/core";
import { mainnet, type Chain } from "@starknet-react/chains";
import ControllerConnector from "@cartridge/connector/controller";
import { Toaster } from "@/components/ui/toaster";
import { gameAccountConnector } from "@/game-account/connector";

// The proposal list is the landing page and ships in the main bundle; every
// other page loads its own chunk on first visit (Layout shows a Suspense
// fallback meanwhile).
const ProposalDetail = lazy(() => import("@/pages/ProposalDetail").then((m) => ({ default: m.ProposalDetail })));
const Delegates = lazy(() => import("@/pages/Delegates").then((m) => ({ default: m.Delegates })));
const CreateProposal = lazy(() => import("@/pages/CreateProposal").then((m) => ({ default: m.CreateProposal })));
const Treasury = lazy(() => import("@/pages/Treasury").then((m) => ({ default: m.Treasury })));

const controllerConnector = new ControllerConnector({
  preset: "survivor-dao",
  // Controller 0.13 still defaults to Cartridge's v0_9 endpoint; a later entry
  // for the same chain replaces it.
  chains: [{ rpcUrl: "https://api.cartridge.gg/x/starknet/mainnet/rpc/v0_10" }],
});

function App() {
  const connectors = [
    // EVM-owned Game Account (Loot Survivor sign-in); absent without a Reown project id.
    ...(gameAccountConnector ? [gameAccountConnector] : []),
    new InjectedConnector({
      options: { id: "argentX", name: "Ready Wallet (formerly Argent)" },
    }),
    new InjectedConnector({
      options: { id: "braavos", name: "Braavos" },
    }),
    controllerConnector,
  ];

  const provider = jsonRpcProvider({
    rpc: (chain: Chain) => {
      switch (chain) {
        case mainnet:
          return {
            nodeUrl:
              import.meta.env.VITE_RPC_URL || "https://rpc.provable.games/rpc",
          };
        default:
          throw new Error(`Unsupported chain: ${chain.network}`);
      }
    },
  });

  return (
    <StarknetConfig
      chains={[mainnet]}
      provider={provider}
      connectors={connectors as unknown as Connector[]}
      explorer={voyager}
    >
      <WalletModalProvider>
      <Router>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Proposals />} />
            <Route path="proposal/:id" element={<ProposalDetail />} />
            <Route path="treasury" element={<Treasury />} />
            <Route path="delegates" element={<Delegates />} />
            <Route path="create" element={<CreateProposal />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Router>
      </WalletModalProvider>
      <Toaster />
    </StarknetConfig>
  );
}

export default App;
