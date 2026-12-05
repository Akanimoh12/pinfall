"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "./Logo";
import { ConnectButton } from "./ConnectButton";

const items = [
  { href: "/arena", label: "Arena" },
  { href: "/faucet", label: "Faucet" },
  { href: "/orders", label: "My orders" },
];

export function Nav() {
  const path = usePathname();
  const onLanding = path === "/";
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-ink/80 backdrop-blur-md">
      <nav className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-4 md:px-8">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoMark />
          <span className="font-display text-2xl tracking-[0.04em]">PINFALL</span>
        </Link>
        <div className="flex flex-wrap items-center gap-5 text-[15px] font-medium md:gap-7">
          {onLanding && (
            <a href="#how" className="text-dust hover:text-cream">
              How it works
            </a>
          )}
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={path?.startsWith(i.href) ? "text-cream" : "text-dust hover:text-cream"}>
              {i.label}
            </Link>
          ))}
          {onLanding ? (
            <Link href="/new" className="btn-copper px-5 py-3">
              Launch app
            </Link>
          ) : (
            <>
              <Link href="/new" className="btn-copper px-5 py-3">
                New stop
              </Link>
              <ConnectButton />
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
