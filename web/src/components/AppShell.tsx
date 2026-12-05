"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useAccount } from "wagmi";
import { useAdapterEvents } from "@/lib/adapter";
import { useCascade } from "@/lib/cascade";
import { CHAIN, IS_ANVIL } from "@/lib/env";
import { ecosystemTotals, isMaintainerOf } from "@/lib/snapshot";
import { Icon, Logo, type IconName } from "./icons";
import { Button, Dot } from "./ui";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** Badge count, read to screen readers as "<count> <countNoun>". */
  count?: number;
  countNoun?: string;
}

const TOOLS: NavItem[] = [{ href: "/sandbox", label: "Sandbox", icon: "wrench" }];

/** Tailwind's `md` breakpoint: the sidebar is always visible from here up. */
const DESKTOP_QUERY = "(min-width: 48rem)";

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-dvh bg-zinc-50">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-zinc-900 focus:px-3 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to main content
      </a>
      <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-200 bg-white md:flex">
        <SidebarContent />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto focus:outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}

/** Brand, navigation and live status: the desktop sidebar and the mobile drawer render the same content. */
function SidebarContent() {
  const path = usePathname();
  const { snapshot, displayState } = useCascade();
  const { connected } = useAdapterEvents();
  const { live, openBounties } = ecosystemTotals(snapshot?.commitments ?? [], displayState);

  const workspace: NavItem[] = [
    { href: "/", label: "Overview", icon: "grid" },
    { href: "/commitments", label: "Commitments", icon: "list", count: live.length || undefined, countNoun: "live" },
    { href: "/bounties", label: "Bounties", icon: "target", count: openBounties.length || undefined, countNoun: "open" },
    { href: "/activity", label: "Activity", icon: "activity" },
  ];

  return (
    <>
      <Link href="/" className="flex h-14 shrink-0 items-center gap-2.5 border-b border-zinc-200 px-5">
        <Logo className="h-5 w-5" />
        <span className="text-[15px] font-semibold tracking-tight">Cascade</span>
      </Link>

      <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        <NavGroup items={workspace} path={path} />
        <NavGroup title="Tools" items={TOOLS} path={path} />
      </nav>

      <div className="space-y-2 border-t border-zinc-200 px-5 py-4 text-xs text-zinc-500">
        <StatusLine label="Network" ok value={IS_ANVIL ? "Anvil (local)" : CHAIN.name} />
        <StatusLine label="Block" ok={!!snapshot} value={snapshot ? `#${snapshot.blockNumber.toString()}` : "–"} />
        <StatusLine label="Event adapter" ok={connected} value={connected ? "Connected" : "Offline"} />
      </div>
    </>
  );
}

function NavGroup({ title, items, path }: { title?: string; items: NavItem[]; path: string }) {
  const titleId = useId();
  return (
    <div>
      {title && (
        <p id={titleId} className="mb-1 px-2 text-xs font-medium text-zinc-500">
          {title}
        </p>
      )}
      <ul aria-labelledby={title ? titleId : undefined} className="space-y-0.5">
        {items.map((n) => {
          const active = isActive(path, n.href);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-9 items-center gap-2.5 rounded-md px-2 text-sm transition-colors focus-visible:-outline-offset-2 md:h-8 ${
                  active ? "bg-zinc-100 font-medium text-zinc-900" : "text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900"
                }`}
              >
                <Icon name={n.icon} className={`h-4 w-4 ${active ? "text-zinc-900" : "text-zinc-500"}`} />
                <span className="flex-1">{n.label}</span>
                {n.count !== undefined && (
                  <>
                    <span aria-hidden="true" className="rounded-full bg-zinc-100 px-1.5 text-[11px] font-medium text-zinc-600 tabular-nums">
                      {n.count}
                    </span>
                    <span className="sr-only">
                      , {n.count} {n.countNoun}
                    </span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function StatusLine({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span>{label}</span>
      <span className="flex items-center gap-1.5 text-zinc-700">
        <Dot className={`h-1.5 w-1.5 ${ok ? "bg-emerald-500" : "bg-zinc-300"}`} />
        {value}
      </span>
    </div>
  );
}

/**
 * Below the `md` breakpoint the sidebar becomes a drawer. A native modal <dialog> traps focus, closes on
 * Escape and returns focus to the menu button on its own; following a link or widening the window closes it.
 */
function MobileNav() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const path = usePathname();

  useEffect(() => {
    dialogRef.current?.close();
  }, [path]);

  useEffect(() => {
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => {
      if (desktop.matches) dialogRef.current?.close();
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, []);

  const open = () => {
    dialogRef.current?.showModal();
    closeRef.current?.focus();
  };
  const close = () => dialogRef.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        aria-controls="mobile-nav"
        className="-ml-1.5 inline-flex h-9 w-9 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 md:hidden"
      >
        <Icon name="menu" className="h-5 w-5" />
        <span className="sr-only">Open navigation</span>
      </button>
      <dialog
        id="mobile-nav"
        ref={dialogRef}
        aria-label="Navigation"
        className="m-0 h-dvh max-h-none w-full max-w-none border-0 bg-transparent p-0 backdrop:bg-zinc-900/30 md:hidden"
      >
        <div className="flex h-full">
          <div className="relative flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              className="absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
            >
              <Icon name="x" className="h-4 w-4" />
              <span className="sr-only">Close navigation</span>
            </button>
            <SidebarContent />
          </div>
          {/* Tap-outside-to-close for pointer users; keyboard users have Escape and the Close button. */}
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={close} className="h-full flex-1 cursor-default" />
        </div>
      </dialog>
    </>
  );
}

/** Role of the connected wallet, so whoever is driving knows which hat they're wearing. */
function useRole(): string | undefined {
  const { address } = useAccount();
  const { snapshot } = useCascade();
  if (!address || !snapshot) return undefined;
  const roles = snapshot.projects.filter((p) => isMaintainerOf(p, address)).map((p) => `${p.name} maintainer`);
  return roles.length ? roles.join(", ") : "Contributor";
}

function Topbar() {
  const role = useRole();
  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 sm:px-6">
      <div className="flex items-center gap-2">
        <MobileNav />
        <Link href="/" className="flex items-center gap-2 md:hidden">
          <Logo className="h-5 w-5" />
          <span className="text-[15px] font-semibold tracking-tight">Cascade</span>
        </Link>
      </div>
      <div className="flex min-w-0 items-center gap-3">
        {role && (
          <span className="hidden items-center gap-1.5 text-[13px] text-zinc-500 lg:flex">
            <Icon name="user" className="h-3.5 w-3.5" />
            <span className="font-medium text-zinc-800">{role}</span>
          </span>
        )}
        <WalletButton />
      </div>
    </header>
  );
}

/** RainbowKit's modals behind a button that matches the rest of the UI. */
function WalletButton() {
  return (
    <ConnectButton.Custom>
      {({ account, chain, mounted, openAccountModal, openChainModal, openConnectModal }) => {
        if (!mounted) return <div className="h-8 w-36" aria-hidden="true" />;
        if (!account)
          return (
            <Button size="sm" onClick={openConnectModal} aria-haspopup="dialog">
              <Icon name="wallet" className="h-3.5 w-3.5" />
              Connect wallet
            </Button>
          );
        if (chain?.unsupported)
          return (
            <Button size="sm" variant="danger" onClick={openChainModal} aria-haspopup="dialog">
              Switch to {CHAIN.name}
            </Button>
          );
        return (
          <button
            type="button"
            onClick={openAccountModal}
            aria-haspopup="dialog"
            className="inline-flex h-8 items-center gap-2 rounded-md border border-zinc-300 bg-white px-2.5 text-[13px] font-medium text-zinc-800 shadow-xs hover:bg-zinc-50"
          >
            <Dot className="h-2 w-2 bg-emerald-500" />
            <span className="sr-only">Connected wallet </span>
            <span className="font-mono">{account.displayName}</span>
          </button>
        );
      }}
    </ConnectButton.Custom>
  );
}
