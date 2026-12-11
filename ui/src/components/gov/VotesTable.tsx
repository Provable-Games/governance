import { useState } from "react";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { bigintToHex } from "@/lib/utils";
import { formatPercent, formatVotes, sameAddress } from "@/lib/format";
import { SUPPORT_LABEL, Support } from "@/lib/proposals";
import type { Vote } from "@/lib/db";
import { AddressChip } from "./AddressChip";
import { SegmentedControl } from "./Bits";
import { EmptyState } from "./States";

const CHOICE_STYLE: Record<number, string> = {
  [Support.For]: "border-for/40 bg-for/[0.14] text-for",
  [Support.Against]: "border-against/40 bg-against/[0.14] text-against",
  [Support.Abstain]: "border-abstain/35 bg-abstain/[0.14] text-abstain",
};
const BAR: Record<number, string> = {
  [Support.For]: "bg-for",
  [Support.Against]: "bg-against",
  [Support.Abstain]: "bg-abstain",
};

type Filter = "all" | "for" | "against" | "abstain";
const FILTER_SUPPORT: Record<Exclude<Filter, "all">, Support> = {
  for: Support.For,
  against: Support.Against,
  abstain: Support.Abstain,
};

/** Who voted, sorted by weight, with share of votes cast. */
export function VotesTable({
  votes,
  usernames,
  account,
  pageSize = 10,
}: {
  /** Already sorted by weight, descending. */
  votes: Vote[];
  usernames?: Map<string, string>;
  account?: string;
  pageSize?: number;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [showAll, setShowAll] = useState(false);
  const total = votes.reduce((acc, v) => acc + BigInt(v.weight), 0n);
  const count = (s: Support) => votes.filter((v) => v.support === s).length;

  if (votes.length === 0) {
    return <EmptyState icon={Users} title="No votes yet" description="Votes appear here as they're cast." />;
  }

  const filtered = filter === "all" ? votes : votes.filter((v) => v.support === FILTER_SUPPORT[filter]);
  const shown = showAll ? filtered : filtered.slice(0, pageSize);

  return (
    <div className="space-y-3">
      <SegmentedControl
        label="Filter votes"
        value={filter}
        onChange={(f) => {
          setFilter(f);
          setShowAll(false);
        }}
        options={[
          { value: "all", label: "All", count: votes.length },
          { value: "for", label: "For", count: count(Support.For) },
          { value: "against", label: "Against", count: count(Support.Against) },
          { value: "abstain", label: "Abstain", count: count(Support.Abstain) },
        ]}
      />
      {filtered.length === 0 ? (
        <p className="py-6 text-center text-body-sm text-fg-3">No votes with this choice.</p>
      ) : (
        <table className="w-full table-fixed border-collapse text-left">
          <caption className="sr-only">Votes, largest first</caption>
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-line">
              <th scope="col" className="label pb-2 font-semibold">Voter</th>
              <th scope="col" className="label w-24 pb-2 font-semibold">Choice</th>
              <th scope="col" className="label w-40 pb-2 text-right font-semibold">Votes</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((v) => {
              const voter = v.voter_hex || bigintToHex(v.voter);
              const weight = BigInt(v.weight);
              const share = total > 0n ? Number((weight * 10000n) / total) / 10000 : 0;
              const mine = sameAddress(voter, account);
              return (
                <tr
                  key={v.event_id}
                  className={cn(
                    "grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 border-b border-line py-3 last:border-0 sm:table-row",
                    mine && "bg-gold/[0.05]",
                  )}
                >
                  <td className="min-w-0 sm:py-3 sm:pr-3">
                    <AddressChip address={voter} usernames={usernames} size="sm" actions={false} />
                    {mine && <span className="ml-2 text-caption font-semibold text-gold">You</span>}
                  </td>
                  <td className="justify-self-end sm:py-3">
                    <span
                      className={cn(
                        "inline-flex h-6 items-center rounded-sm border px-2 text-caption font-semibold",
                        CHOICE_STYLE[v.support],
                      )}
                    >
                      {SUPPORT_LABEL[v.support as Support] ?? "Unknown"}
                    </span>
                  </td>
                  <td className="col-span-2 sm:py-3 sm:text-right">
                    <div className="flex items-center gap-3 sm:justify-end">
                      <div className="h-1.5 flex-1 rounded-full bg-raised sm:max-w-16" aria-hidden="true">
                        <div
                          className={cn("h-full rounded-full", BAR[v.support])}
                          style={{ width: `${Math.max(share * 100, 1)}%` }}
                        />
                      </div>
                      <span className="num text-body-sm text-fg">{formatVotes(weight)}</span>
                      <span className="num w-12 text-right text-caption text-fg-3">{formatPercent(share)}</span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {filtered.length > pageSize && (
        <Button variant="secondary" className="w-full" onClick={() => setShowAll((s) => !s)}>
          {showAll ? "Show top " + pageSize : `Show all ${filtered.length} voters`}
        </Button>
      )}
    </div>
  );
}
