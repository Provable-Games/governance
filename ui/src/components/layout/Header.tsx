import { useEffect, useId, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useAccount, useDisconnect } from "@starknet-react/core";
import {
  ChevronDown,
  Copy,
  ExternalLink,
  LogOut,
  Menu,
  Scroll,
  User,
  Users,
  Vault,
  Vote,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWalletModal } from "@/hooks/useWalletModal";
import { Avatar } from "@/components/gov/AddressChip";
import { useControllerProfile, useControllerUsername } from "@/hooks/useController";
import { useAccountToken } from "@/hooks/useAccountToken";
import { useGameAccountIdentity } from "@/game-account/store";
import { formatVotesCompact, shortHex } from "@/lib/format";
import { explorerContract } from "@/lib/explorer";
import { cn } from "@/lib/utils";

const NAV = [
  { name: "Proposals", href: "/", icon: Vote, match: (p: string) => p === "/" || p.startsWith("/proposal/") },
  { name: "Delegates", href: "/delegates", icon: Users, match: (p: string) => p.startsWith("/delegates") },
  { name: "Create proposal", href: "/create", icon: Scroll, match: (p: string) => p.startsWith("/create") },
  { name: "Treasury", href: "/treasury", icon: Vault, match: (p: string) => p.startsWith("/treasury") },
];

function AccountMenu({ onAfterAction }: { onAfterAction?: () => void }) {
  const { address } = useAccount();
  const { disconnect } = useDisconnect();
  const { openProfile } = useControllerProfile();
  const { username } = useControllerUsername();
  const { data } = useAccountToken(address);
  const gameAccount = useGameAccountIdentity();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!address) return null;
  const close = () => {
    setOpen(false);
    onAfterAction?.();
  };
  const itemClass =
    "flex h-11 w-full items-center gap-3 rounded-md px-3 text-left text-body-sm text-fg-2 transition-colors hover:bg-raised hover:text-fg";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 items-center gap-2 rounded-md border border-line-strong bg-surface pl-2 pr-3 transition-colors hover:bg-raised"
      >
        <Avatar address={address} size={26} />
        <span className="max-w-[9rem] truncate text-body-sm font-semibold text-fg">
          {username || shortHex(address)}
        </span>
        {data && (
          <span className="num hidden rounded-sm bg-gold/[0.14] px-1.5 text-caption font-semibold text-gold lg:inline">
            {formatVotesCompact(data.votes)} votes
          </span>
        )}
        <ChevronDown className="h-4 w-4 text-fg-3" aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 rounded-lg border border-line-strong bg-overlay p-2 shadow-e3"
        >
          <div className="border-b border-line px-3 pb-3 pt-2">
            <p className="truncate text-body-sm font-semibold text-fg">{username || shortHex(address)}</p>
            <p className="truncate font-mono text-caption text-fg-3">{shortHex(address, 6, 6)}</p>
            {gameAccount && <GameAccountDetails owner={gameAccount.owner} deployed={gameAccount.deployed} />}
            {data && (
              <dl className="num mt-2 grid grid-cols-2 gap-2 text-caption">
                <div>
                  <dt className="text-fg-3">Voting power</dt>
                  <dd className="text-body-sm text-gold">{formatVotesCompact(data.votes)}</dd>
                </div>
                <div>
                  <dt className="text-fg-3">Balance</dt>
                  <dd className="text-body-sm text-fg">{formatVotesCompact(data.balance)}</dd>
                </div>
              </dl>
            )}
          </div>
          <div className="pt-2">
            {username && (
              <button type="button" className={itemClass} onClick={() => { openProfile(); close(); }}>
                <User className="h-4 w-4" aria-hidden="true" /> Controller profile
              </button>
            )}
            <Link to="/delegates" className={itemClass} onClick={close}>
              <Users className="h-4 w-4" aria-hidden="true" /> Your delegation
            </Link>
            <button
              type="button"
              className={itemClass}
              onClick={async () => {
                await navigator.clipboard.writeText(address).catch(() => undefined);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              <span aria-live="polite">{copied ? "Copied" : "Copy address"}</span>
            </button>
            <a
              href={explorerContract(address)}
              target="_blank"
              rel="noopener noreferrer"
              className={itemClass}
              onClick={close}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" /> View on Voyager
            </a>
            <button
              type="button"
              className={cn(itemClass, "text-against hover:text-against")}
              onClick={() => {
                disconnect();
                close();
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" /> Disconnect
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Which Ethereum wallet owns a connected Game Account, and whether it is set up yet. */
function GameAccountDetails({ owner, deployed }: { owner: string; deployed?: boolean }) {
  return (
    <>
      <p className="mt-1 truncate text-caption text-fg-3">
        Game Account · owner <span className="font-mono">{shortHex(owner, 6, 4)}</span>
      </p>
      {deployed === false && (
        <p className="mt-2 rounded-md bg-warn/[0.1] p-2 text-caption text-warn">
          Not set up yet. Play Loot Survivor once with this wallet to vote or delegate.
        </p>
      )}
    </>
  );
}

export function Header() {
  const location = useLocation();
  const { address, isConnected } = useAccount();
  const { disconnect } = useDisconnect();
  const { openWalletModal } = useWalletModal();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { data } = useAccountToken(isConnected ? address : undefined);
  const { username } = useControllerUsername();
  const gameAccount = useGameAccountIdentity();

  // Close the drawer on navigation.
  useEffect(() => setDrawerOpen(false), [location.pathname]);

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-content items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-6 lg:gap-10">
          <Link to="/" className="shrink-0 rounded-md" aria-label="Survivor DAO, proposals">
            <img src="/logo.svg" alt="" width={321} height={48} className="h-8 w-auto sm:h-10" />
          </Link>
          <nav aria-label="Main" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {NAV.map((item) => {
                const active = item.match(location.pathname);
                return (
                  <li key={item.href}>
                    <NavLink
                      to={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex h-11 items-center rounded-md px-3 text-body-sm font-semibold transition-colors duration-fast",
                        active ? "text-fg" : "text-fg-2 hover:bg-raised hover:text-fg",
                      )}
                    >
                      {item.name}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-3 -bottom-[11px] h-0.5 rounded-full bg-gold"
                        />
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="hidden md:block">
          {isConnected && address ? (
            <AccountMenu />
          ) : (
            <Button onClick={openWalletModal}>
              <Wallet /> Connect wallet
            </Button>
          )}
        </div>

        <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
          <DialogPrimitive.Trigger asChild>
            <button
              type="button"
              className="inline-flex h-11 w-11 items-center justify-center rounded-md text-fg hover:bg-raised md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-6 w-6" aria-hidden="true" />
            </button>
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-bg/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
            <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-50 flex w-[min(88vw,360px)] flex-col border-l border-line bg-surface shadow-e3 duration-slow data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right">
              <div className="flex h-16 items-center justify-between border-b border-line px-4">
                <DialogPrimitive.Title className="font-display text-h2 text-fg">Menu</DialogPrimitive.Title>
                <DialogPrimitive.Description className="sr-only">
                  Site navigation and wallet
                </DialogPrimitive.Description>
                <DialogPrimitive.Close
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md text-fg-2 hover:bg-raised hover:text-fg"
                  aria-label="Close menu"
                >
                  <X className="h-6 w-6" aria-hidden="true" />
                </DialogPrimitive.Close>
              </div>
              <nav aria-label="Main" className="flex-1 overflow-y-auto p-3">
                <ul className="space-y-1">
                  {NAV.map((item) => {
                    const Icon = item.icon;
                    const active = item.match(location.pathname);
                    return (
                      <li key={item.href}>
                        <NavLink
                          to={item.href}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex h-14 items-center gap-3 rounded-md px-3 text-body font-semibold transition-colors",
                            active
                              ? "bg-raised text-fg shadow-[inset_3px_0_0_rgb(var(--c-gold))]"
                              : "text-fg-2 hover:bg-raised hover:text-fg",
                          )}
                        >
                          <Icon className={cn("h-5 w-5", active ? "text-gold" : "text-fg-3")} aria-hidden="true" />
                          {item.name}
                        </NavLink>
                      </li>
                    );
                  })}
                </ul>
              </nav>
              <div className="border-t border-line p-4">
                {isConnected && address ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <Avatar address={address} size={36} />
                      <div className="min-w-0">
                        <p className="truncate text-body-sm font-semibold text-fg">
                          {username || shortHex(address)}
                        </p>
                        <p className="num text-caption text-fg-3">
                          {data ? `${formatVotesCompact(data.votes)} votes` : " "}
                        </p>
                        {gameAccount && (
                          <GameAccountDetails owner={gameAccount.owner} deployed={gameAccount.deployed} />
                        )}
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      className="w-full"
                      onClick={() => {
                        disconnect();
                        setDrawerOpen(false);
                      }}
                    >
                      <LogOut /> Disconnect
                    </Button>
                  </div>
                ) : (
                  <Button
                    className="w-full"
                    onClick={() => {
                      setDrawerOpen(false);
                      openWalletModal();
                    }}
                  >
                    <Wallet /> Connect wallet
                  </Button>
                )}
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </div>

    </header>
  );
}
