// Contract addresses - Update these with your deployed contract addresses
export const GOVERNOR_ADDRESS =
  "0x050897ea9df71b661b8eac53162be37552e729ee9d33a6f9ae0b61c95a11209e";

// Temporary upgraded governor address for multicall voting
// Set via VITE_UPGRADED_GOVERNOR_ADDRESS environment variable
// Leave empty to disable multicall voting
export const UPGRADED_GOVERNOR_ADDRESS =
  "0x0200bddab3e990ee5807558804cb81068cc3115afa2cc1e3f9500b24ea192f64";

export const TOKEN_ADDRESS =
  "0x042dd777885ad2c116be96d4d634abc90a26a790ffb5871e037dd5ae7d2ec86b";

// DAO Treasury address (Survivor DAO)
export const DAO_TREASURY_ADDRESS =
  "0x041bb7729efa185f2cab327de0a668886302f1d4969e3edf504c4741648f858b";

// Tokens shown on the Treasury page, read from RPC. Add an entry here if the
// DAO starts holding a new token; anything not listed is not displayed.
export const TREASURY_TOKENS: {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  logo?: string;
}[] = [
  {
    address: TOKEN_ADDRESS,
    symbol: "SURVIVOR",
    name: "Survivor",
    decimals: 18,
    logo: "/images/survivor_token.webp",
  },
  {
    address:
      "0x033068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb",
    symbol: "USDC",
    name: "USD Coin",
    decimals: 6,
  },
  {
    address:
      "0x053c91253bc9682c04929ca02ed00b3e423f6710d2ee7e0d5ebb06f3ecf368a8",
    symbol: "USDC.e",
    name: "Bridged USDC",
    decimals: 6,
  },
  {
    address:
      "0x0124aeb495b947201f5fac96fd1138e326ad86195b98df6dec9009158a533b49",
    symbol: "LORDS",
    name: "Lords",
    decimals: 18,
  },
  {
    address:
      "0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d",
    symbol: "STRK",
    name: "Starknet Token",
    decimals: 18,
  },
  {
    address:
      "0x049d36570d4e46f48e99674bd3fcc84644ddd6b96f7c741b1562b82f9e004dc7",
    symbol: "ETH",
    name: "Ether",
    decimals: 18,
  },
  {
    address:
      "0x03fe2b97c1fd336e750087d68b9b867997fd64a2661ff3ca5a7c771641e8e7ac",
    symbol: "WBTC",
    name: "Wrapped BTC",
    decimals: 8,
  },
  {
    address:
      "0x068f5c6a61780768455de69077e07e89787839bf8166decfbf92b645209c0fb8",
    symbol: "USDT",
    name: "Tether USD",
    decimals: 6,
  },
  {
    address:
      "0x075afe6402ad5a5c20dd25e10ec3b3986acaa647b77e4ae24b0cbc9a54a27a87",
    symbol: "EKUBO",
    name: "Ekubo Protocol",
    decimals: 18,
    logo: "/images/ekubo.svg",
  },
];

// Governance parameters: fallback text only. The UI reads the live values
// from the governor (lib/governor.ts readGovernanceParams).
export const GOVERNANCE_PARAMS = {
  PROPOSAL_THRESHOLD: "50,000 tokens",
  VOTING_DELAY: "1 hour",
  VOTING_PERIOD: "5 days",
  QUORUM_REQUIRED: "30%",
} as const;

// Proposal IDs to hide by default (test proposals)
// Add proposal IDs as strings to this array
export const HIDDEN_PROPOSAL_IDS: string[] = [
  "320530168179864302263662348167184547792720133320875131355752299317931249854",
  "2347451660066214803060244075219873127276851356926557895508237005268790872948",
  "839401748730836358660634017635665970870347091589689784241963966497375262084",
];

// Treasury governance token breakdown
// Initial allocation to DAO treasury
export const GOVERNANCE_TOKEN_INITIAL_ALLOCATION = 1_000_000;

// Custom titles for specific proposal IDs
// Maps proposal ID to a custom display title
export const CUSTOM_PROPOSAL_TITLES: Record<string, string> = {
  "1433524114456312042611743953357569740895908601465234800270746577866087880958":
    "SURVIVOR Liquidity Proposal",
  "3456536438631191015119676525924626082174950820016824948341039738789869108777":
    "Retroactive Funding for Beast DEX & Marketplace",
};

/**
 * Proposals that passed but whose actions would revert if executed, with the
 * reason shown to visitors. The site deliberately offers no queue or execute
 * button for them; queueing alone would still succeed on-chain.
 */
export const UNEXECUTABLE_PROPOSALS: Record<string, string> = {
  // SURVIVOR Liquidity Proposal. Checked on mainnet 2026-12-10: state() is
  // Succeeded, a starknet_call to queue with the indexed calls succeeds, and
  // call 3 (Ekubo positions mint_and_deposit) reverts with
  // POOL_NOT_INITIALIZED: Ekubo core get_pool_price for its pool key returns
  // sqrt_ratio 0. Re-check before changing this entry.
  "1433524114456312042611743953357569740895908601465234800270746577866087880958":
    "Its Ekubo liquidity deposit targets a SURVIVOR/USDC pool that isn't initialized, so execution would revert.",
};

// Kept for existing callers: the ids of UNEXECUTABLE_PROPOSALS.
export const INVALID_CALLDATA_PROPOSAL_IDS: string[] = Object.keys(UNEXECUTABLE_PROPOSALS);
