/**
 * Two real proposals from the mainnet governor, read from their
 * ProposalCreated events. On 2026-12-16 the governor's own
 * `hash_proposal(calls, descriptionHash)` returned each `proposalId` for
 * these values, so they pin how queue/execute must hash a description.
 * 0x3810… was executed; its description has a non-ASCII dash ("–").
 */
export const MAINNET_PROPOSALS = [
  {
    "proposalId": "0x3810114d7e205ea4c64c15d49284aa3cb83eefbe7a4eb6b94e1e7918f80c383",
    "createdTx": "0x58c7235aa5d74b26d58e5c5973d6e8344c67b619d73c33e7197b4f9b8eaeb56",
    "description": "# INITIAL TEST – Proposal to Withdraw 1 STRK\n\n## Summary\nThis proposal serves as a test transaction to withdraw 1 STRK from the treasury.\n\nThe purpose is to validate the governance configuration and confirm that the system can reliably reach and record the 3M quorum threshold.\n\nIn parallel, there is a separate proposal introducing an upgradable version of the governance contracts, designed to align with the structure of the Wyoming LLC. A vote on this will translate to a vote on that so we can check the same functionality.",
    "descriptionHash": "0x70c4328bf24e8e6f00e3667fd69414d11034e5a44ca886a6476b4a058bc910",
    "calls": [
      {
        "to": "0x4718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d",
        "selector": "0x83afd3f4caedc6eebf44246fe54e38c95e3179a5ec9ea81740eca5b482d12e",
        "calldata": [
          "0xb39b235b44c53a2e9f0c5d35939d9c8e8dafdd0a2ba2e695b501fc1e9fd2f",
          "0xde0b6b3a7640000",
          "0x0"
        ]
      }
    ]
  },
  {
    "proposalId": "0xb569e4b682fdac5d54ef40229a34453cdc34559392bdad18028bcb009b90be",
    "createdTx": "0x3cc4e2daa57d8dfd5b340c88a9846d034a259a2dd932666cd0252f2ec5fffa6",
    "description": "# Test Proposal for withdrawing 1 STRK\n\n## Summary\nThis is a test proposal for withdrawing 1 STRK out of the treasury.",
    "descriptionHash": "0x2271036b8589fb6afb9a1927e84125b4a7d069e853e0d85264aee7b619051b2",
    "calls": [
      {
        "to": "0x4718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d",
        "selector": "0x7472616e73666572",
        "calldata": [
          "0x26a83fedfbdc1030e1730a0dbf2d6df79ffd3c27daa0bbe101a499e5d8d6a07",
          "0xde0b6b3a7640000",
          "0x0"
        ]
      }
    ]
  }
] as const;
