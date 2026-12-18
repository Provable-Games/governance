import { DAO_TREASURY_ADDRESS, GOVERNOR_ADDRESS, TOKEN_ADDRESS } from "@/lib/constants";
import { AddressChip } from "@/components/gov/AddressChip";

const CONTRACTS = [
  { label: "Governor", address: GOVERNOR_ADDRESS },
  { label: "SURVIVOR token", address: TOKEN_ADDRESS },
  { label: "Treasury", address: DAO_TREASURY_ADDRESS },
];

/** Contract addresses users can verify, plus where the data comes from. */
export function Footer() {
  return (
    <footer className="mt-16 border-t border-line bg-bg/80">
      <div className="mx-auto grid max-w-content gap-8 px-4 py-8 sm:px-6 md:grid-cols-[1fr_auto] lg:px-8">
        <div>
          <p className="label mb-3">Contracts</p>
          <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-3">
            {CONTRACTS.map((c) => (
              <div key={c.label} className="min-w-0">
                <dt className="text-caption text-fg-3">{c.label}</dt>
                <dd>
                  <AddressChip address={c.address} size="sm" showName={false} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="max-w-xs text-caption text-fg-3 md:text-right">
          <p>
            Proposal state, quorum and balances are read from Starknet. Votes and history come
            from the Survivor governance indexer.
          </p>
          <p className="mt-2">
            <a
              href="https://docs.provable.games/lootsurvivor/token/tokenomics"
              target="_blank"
              rel="noopener noreferrer"
              className="text-fg-2 underline hover:text-gold"
            >
              SURVIVOR docs
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
