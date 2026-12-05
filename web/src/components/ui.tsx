"use client";

import { explorerAddressUrl, explorerTxUrl } from "@cascade/shared";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { CHAIN_ID } from "@/lib/env";
import { STATE_META, shortAddr, shortHash } from "@/lib/format";
import { sameAddress } from "@/lib/snapshot";
import { isHttpUrl } from "@/lib/urls";
import { Icon } from "./icons";

// ── layout ──────────────────────────────────────────────────────────────────

export function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-6 lg:px-8">{children}</div>;
}

export interface Crumb {
  href?: string;
  label: string;
}

export function PageHeader({
  title,
  description,
  actions,
  crumbs,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  crumbs?: Crumb[];
}) {
  return (
    <div className="mb-6">
      {crumbs && <Breadcrumbs crumbs={crumbs} />}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-900">{title}</h1>
          {description && <p className="mt-1 text-sm text-zinc-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** Trail of parent pages; the last crumb is the current page. */
function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-2">
      <ol className="flex flex-wrap items-center gap-1.5 text-[13px] text-zinc-500">
        {crumbs.map((c, i) => (
          <li key={c.label} className="flex items-center gap-1.5">
            {i > 0 && (
              <span aria-hidden="true" className="text-zinc-300">
                /
              </span>
            )}
            {c.href ? (
              <Link href={c.href} className="hover:text-zinc-900">
                {c.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-zinc-700">
                {c.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-lg border border-zinc-200 bg-white shadow-xs ${className}`}>{children}</section>;
}

export function CardHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-zinc-200 px-5 py-3">
      <div className="min-w-0">
        <h2 className="text-sm font-semibold text-zinc-900">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-zinc-500">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`px-5 py-4 ${className}`}>{children}</div>;
}

export function EmptyState({ title, body, action }: { title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="text-sm font-medium text-zinc-900">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-sm text-zinc-500">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/** "Loading…" text that screen readers announce politely. */
export function LoadingText({ children = "Loading…", className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <p role="status" className={`text-sm text-zinc-500 ${className}`}>
      {children}
    </p>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <Card className="px-5 py-4">
      <div className="text-[13px] text-zinc-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900 tabular-nums">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-zinc-500">{hint}</div>}
    </Card>
  );
}

/** Key/value rows for detail sidebars. */
export function DescList({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-zinc-100">{children}</dl>;
}

export function DescRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 text-sm">
      <dt className="shrink-0 text-zinc-500">{term}</dt>
      <dd className="min-w-0 text-right text-zinc-900">{children}</dd>
    </div>
  );
}

const NOTICE = {
  amber: "border-amber-200 bg-amber-50 text-amber-900",
  red: "border-red-200 bg-red-50 text-red-800",
  green: "border-emerald-200 bg-emerald-50 text-emerald-900",
  neutral: "border-zinc-200 bg-zinc-50 text-zinc-700",
};
type NoticeTone = keyof typeof NOTICE;

/** Errors interrupt screen-reader users; confirmations are announced politely; other notices are static text. */
const NOTICE_ROLE: Partial<Record<NoticeTone, "alert" | "status">> = { red: "alert", green: "status" };

export function Notice({ tone = "neutral", role = NOTICE_ROLE[tone], children }: { tone?: NoticeTone; role?: "alert" | "status"; children: ReactNode }) {
  return (
    <div role={role} className={`rounded-md border px-3 py-2 text-[13px] leading-5 ${NOTICE[tone]}`}>
      {children}
    </div>
  );
}

/** Small coloured status dot. Decorative: the text next to it carries the meaning. */
export function Dot({ className }: { className: string }) {
  return <span aria-hidden="true" className={`inline-block shrink-0 rounded-full ${className}`} />;
}

// ── controls ────────────────────────────────────────────────────────────────

type Variant = "primary" | "secondary" | "success" | "danger" | "ghost";
type Size = "sm" | "md";

/** Text on every filled variant keeps at least 4.5:1 contrast (emerald-700, not 600, behind white text). */
const VARIANT: Record<Variant, string> = {
  primary: "bg-zinc-900 text-white shadow-xs hover:bg-zinc-700",
  secondary: "border border-zinc-300 bg-white text-zinc-800 shadow-xs hover:bg-zinc-50",
  success: "bg-emerald-700 text-white shadow-xs hover:bg-emerald-800",
  danger: "bg-red-600 text-white shadow-xs hover:bg-red-700",
  ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900",
};
const SIZE: Record<Size, string> = { sm: "h-8 px-3 text-[13px]", md: "h-9 px-4 text-sm" };

export const buttonCls = (variant: Variant = "primary", size: Size = "md") =>
  `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors disabled:pointer-events-none disabled:opacity-45 ${VARIANT[variant]} ${SIZE[size]}`;

/** A button that never submits a form by accident: pass type="submit" explicitly when it should. */
export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={`${buttonCls(variant, size)} ${className}`} {...props} />;
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  children,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}) {
  return (
    <Link href={href} className={buttonCls(variant, size)}>
      {children}
    </Link>
  );
}

export function Label({ children, htmlFor, id }: { children: ReactNode; htmlFor?: string; id?: string }) {
  return (
    <label htmlFor={htmlFor} id={id} className="mb-1.5 block text-[13px] font-medium text-zinc-700">
      {children}
    </label>
  );
}

export function Hint({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p id={id} className="mt-1.5 text-xs text-zinc-500">
      {children}
    </p>
  );
}

/** Inline validation message; point the input's aria-describedby at its id. */
export function FieldError({ children, id }: { children: ReactNode; id: string }) {
  return (
    <p id={id} className="mt-1.5 text-xs text-red-700">
      {children}
    </p>
  );
}

/**
 * Text inputs and selects. The focus ring is a box-shadow plus a transparent outline (`outline-hidden`), which
 * stays visible in Windows High Contrast; aria-invalid="true" turns the border red.
 */
export const inputCls =
  "block h-9 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 shadow-xs placeholder:text-zinc-500 focus:border-zinc-900 focus:outline-hidden focus:ring-1 focus:ring-zinc-900 aria-invalid:border-red-500 aria-invalid:focus:ring-red-600 disabled:bg-zinc-50 disabled:text-zinc-500";

// ── links ───────────────────────────────────────────────────────────────────

/**
 * A link that opens in a new tab: it tells screen readers so and never exposes `window.opener`.
 * On-chain strings are untrusted, so anything but an absolute http(s) URL renders as plain text.
 */
export function NewTabLink({ href, children, className = "", title }: { href: string; children: ReactNode; className?: string; title?: string }) {
  if (!isHttpUrl(href)) {
    return (
      <span className={className} title={title}>
        {children}
      </span>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} title={title}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** Blue new-tab link with the external-link icon. */
export function ExternalLink({ href, children, className = "" }: { href: string; children: ReactNode; className?: string }) {
  return (
    <NewTabLink href={href} className={`inline-flex items-center gap-1 text-blue-600 hover:underline ${className}`}>
      {children}
      <Icon name="external" className="h-3 w-3 shrink-0" />
    </NewTabLink>
  );
}

// ── data display ────────────────────────────────────────────────────────────

const PILL = {
  neutral: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  blue: "bg-blue-50 text-blue-700 ring-blue-200",
  purple: "bg-violet-50 text-violet-700 ring-violet-200",
};
export type PillTone = keyof typeof PILL;

export function Pill({ tone = "neutral", children, title }: { tone?: PillTone; children: ReactNode; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${PILL[tone]}`}>
      {children}
    </span>
  );
}

export function StateBadge({ state, size = "md" }: { state?: number; size?: "sm" | "md" }) {
  if (state === undefined) return null;
  const m = STATE_META[state];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-medium ring-1 ring-inset ${size === "sm" ? "text-[11px]" : "text-xs"} ${m.badge}`}
    >
      <Dot className={`h-1.5 w-1.5 ${m.dot}`} />
      {m.label}
    </span>
  );
}

/** Tx hash: Etherscan link on Sepolia, plain mono text on Anvil. */
export function TxLink({ hash, className = "" }: { hash?: string; className?: string }) {
  if (!hash) return null;
  const url = explorerTxUrl(CHAIN_ID, hash);
  if (!url) {
    return (
      <span className={`font-mono text-xs text-zinc-500 ${className}`} title={hash}>
        {shortHash(hash)}
      </span>
    );
  }
  return (
    <NewTabLink href={url} title={hash} className={`inline-flex items-center gap-1 font-mono text-xs text-blue-600 hover:underline ${className}`}>
      <span className="sr-only">Transaction </span>
      {shortHash(hash)}
      <Icon name="external" className="h-3 w-3" />
    </NewTabLink>
  );
}

export function AddressText({ address, you }: { address?: string; you?: string }) {
  if (!address) return null;
  const url = explorerAddressUrl(CHAIN_ID, address);
  const text = (
    <span className="inline-flex items-center gap-1.5 font-mono text-[13px]">
      {shortAddr(address)}
      {sameAddress(address, you) && <span className="rounded bg-zinc-100 px-1.5 py-px font-sans text-[11px] font-medium text-zinc-600">you</span>}
    </span>
  );
  return url ? (
    <NewTabLink href={url} className="hover:text-blue-600" title={address}>
      {text}
    </NewTabLink>
  ) : (
    <span title={address}>{text}</span>
  );
}
