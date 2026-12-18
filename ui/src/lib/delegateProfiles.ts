/**
 * Delegate Profile Configuration
 *
 * This file contains custom profiles for known delegates.
 * To add your delegate profile, create a PR with your information added to the profiles array.
 */

export interface DelegateProfile {
  address: string; // Starknet address (will be normalized for matching)
  name: string;
  avatar?: string; // URL to avatar image (supports .png, .jpg, .jpeg, .svg, .webp)
  description?: string;
  twitter?: string; // Twitter handle (without @)
  website?: string;
}

/**
 * Normalize address for comparison (lowercase, remove leading zeros after 0x)
 */
export function normalizeAddress(address: string): string {
  const cleaned = address.toLowerCase().trim();
  // Remove leading zeros after 0x prefix for consistent comparison
  if (cleaned.startsWith("0x")) {
    return "0x" + cleaned.slice(2).replace(/^0+/, "");
  }
  return cleaned;
}

/**
 * Get delegate profile by address
 */
export function getDelegateProfile(
  address: string
): DelegateProfile | undefined {
  const normalized = normalizeAddress(address);
  return delegateProfiles.find(
    (profile) => normalizeAddress(profile.address) == normalized
  );
}

/**
 * Delegate profiles configuration
 * Add your profile here or submit a PR to add it!
 */
export const delegateProfiles: DelegateProfile[] = [
  {
    address:
      "0x026a83fedfbdc1030e1730a0dbf2d6df79ffd3c27daa0bbe101a499e5d8d6a07",
    name: "Distracteddev",
    avatar: "/avatars/dd_avatar.png",
    description: "Active governance participant",
  },
  {
    address:
      "0x000b39b235b44c53a2e9f0c5d35939d9c8e8dafdd0a2ba2e695b501fc1e9fd2f",
    name: "Provable Games",
    avatar: "/avatars/pg_avatar.svg",
    description: "Community delegate",
  },
  {
    address:
      "0x0159088470dd272f3d78d270cbf13be0bbe378e09c09f56dd33dc42501309c0c",
    name: "Loothero",
    avatar: "/avatars/lh_avatar.jpg",
    description: "Governance contributor",
  },
  {
    address:
      "0x06f54416ab3202f6752ab16403d17f711c7e4386c12543e2bb52414d5b362c18",
    name: "Await",
    avatar: "/avatars/await_avatar.jpg",
    description: "Provable Games team",
  },

  // Survivor DAO contracts
  {
    address:
      "0x050897ea9df71b661b8eac53162be37552e729ee9d33a6f9ae0b61c95a11209e",
    name: "Survivor DAO Governor",
    avatar: "/favicon.svg",
    description: "Governor contract",
  },
  {
    address:
      "0x042dd777885ad2c116be96d4d634abc90a26a790ffb5871e037dd5ae7d2ec86b",
    name: "SURVIVOR token",
    avatar: "/images/survivor_token.webp",
    description: "Token contract",
  },
  {
    address:
      "0x041bb7729efa185f2cab327de0a668886302f1d4969e3edf504c4741648f858b",
    name: "Survivor DAO Treasury",
    avatar: "/avatars/treasury.svg",
    description: "DAO treasury",
  },

  // Multisigs identified from the SURVIVOR launch distribution
  // (tokenomics: docs.provable.games/lootsurvivor/token/tokenomics)
  {
    address:
      "0x0248f76e72088853c3fe96cad8f7f075c9e514b862a6e9a3d5957ea5522ebb6d",
    name: "Provable Games multisig",
    avatar: "/avatars/pg_avatar.svg",
    description: "Founding multisig that received the SURVIVOR mint",
  },
  {
    address:
      "0x061a55ab9a4c739ab1d4e04a4f6628d51b8601de150d2ee46c7835c8da5964dd",
    name: "Loot (launch multisig)",
    avatar: "/avatars/loot.png",
    description: "Received the Loot ecosystem allocation at launch",
  },
  {
    address:
      "0x07eaf35bdbd8ba399c7b206c9e4d68cc0a78cc4fa214b3be4ab2db17c5bf0e0e",
    name: "Loot multisig",
    avatar: "/avatars/loot.png",
    description: "Holds the SURVIVOR moved from the Loot launch multisig",
  },
  {
    address:
      "0x063efc961609a18b04380a705926a43a70ddd68165fb9d2b958758b2a92063f8",
    name: "1337 Skulls",
    avatar: "/avatars/1337skulls.png",
    description: "1337 Skulls ecosystem allocation multisig",
  },
  {
    address:
      "0x027368e1d521eb64471bef5d355917deaead504b568012b55325c2b555cb630e",
    name: "Genesis Project",
    avatar: "/avatars/genesis.svg",
    description: "Genesis Project ecosystem allocation multisig",
  },
  {
    address:
      "0x049fb4281d13e1f5f488540cd051e1507149e99cc2e22635101041ec5e4e4557",
    name: "Biblio (Loot Realms)",
    avatar: "/avatars/realms.png",
    description: "Biblio ecosystem allocation",
  },
];
