"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { MemberBackBar } from "@/components/nav/MemberBackBar";
import { EmptyState, type EmptyStateProps } from "@/features/quiz-classes/components/EmptyScene";
import { MARKET_ON, useMarketConfig } from "../api";
import type { MarketConfig } from "../types";
import { LinkButton, PageSpinner, SecondaryButton } from "./ui";

/**
 * Page states: the gate every marketplace page goes through, and the empty,
 * missing and error scenes (flat inline drawings in brand colours on the
 * shared empty-state layout, so nothing to download).
 */

/**
 * The frame (public pages get the back bar under the site header, dashboard
 * pages sit in the dashboard) and the "not open yet" and loading states, so
 * pages only draw their content.
 */
export function MarketGate({
  shell,
  wide = false,
  backdrop = false,
  back = "/marketplace",
  children,
}: {
  shell: "public" | "dashboard";
  wide?: boolean;
  /** The band's colours echoed on the page behind it (pages that show the shoppers band). */
  backdrop?: boolean;
  back?: string;
  children: (config: MarketConfig) => ReactNode;
}) {
  const config = useMarketConfig();
  const closed = !MARKET_ON || config.isError || (config.data && !config.data.enabled);
  const body = closed ? <MarketClosed /> : config.data ? children(config.data) : <PageSpinner />;

  if (shell === "dashboard") {
    return <div className={`mx-auto w-full px-4 pb-24 pt-4 text-white sm:px-6 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>{body}</div>;
  }
  return (
    <>
      <MemberBackBar fallbackHref={back} />
      <div className="relative overflow-x-clip">
        {backdrop || closed ? <MarketBackdrop /> : null}
        <main className={`relative mx-auto px-4 pb-32 pt-24 text-white sm:px-6 ${wide ? "max-w-6xl" : "max-w-3xl"}`}>{body}</main>
      </div>
    </>
  );
}

/**
 * Each band panel's colour spills up onto the page behind it as a wide arc
 * (violet, mauve, plum), flat tints on the navy. One SVG, stretched to the
 * page width; it ends around the title so the offers sit on calm navy.
 */
function MarketBackdrop() {
  return (
    <svg aria-hidden viewBox="0 0 1440 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 h-[500px] w-full sm:h-[600px] lg:h-[680px]">
      <path d="M0 0H560C520 35 420 70 0 78Z" fill="rgb(106 87 229 / 0.16)" />
      <path d="M380 0H1060C1040 30 900 60 720 62C540 60 400 30 380 0Z" fill="rgb(159 127 157 / 0.12)" />
      <path d="M880 0H1440V78C1020 70 920 35 880 0Z" fill="rgb(110 74 115 / 0.24)" />
    </svg>
  );
}

const PURPLE = "#6a57e5";
const BLUE = "#5099f8";
const GREEN = "#14c877";
const AMBER = "#ffb020";
const RED = "#f5313b";
const INK = "#0f1422";
const CARD = "#1d2436";
const LINE = "rgba(255,255,255,0.14)";

export type MarketScene = "empty-shelf" | "no-orders" | "not-found" | "offline" | "open-store" | "in-review" | "closed" | "no-results";

function Backdrop({ children }: { children: ReactNode }) {
  return (
    <>
      <circle cx="100" cy="78" r="64" fill={PURPLE} opacity="0.12" />
      <circle cx="36" cy="34" r="4" fill={AMBER} />
      <circle cx="168" cy="40" r="3" fill={BLUE} />
      <path d="M162 106l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" fill={GREEN} />
      <path d="M30 98l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill={PURPLE} />
      {children}
      <ellipse cx="100" cy="146" rx="62" ry="6" fill="#000" opacity="0.35" />
    </>
  );
}

/** A shopfront with an awning; `door` changes with the scene. */
function Shop({ door }: { door: ReactNode }) {
  return (
    <Backdrop>
      <rect x="50" y="62" width="100" height="78" rx="6" fill={CARD} stroke={LINE} />
      <path d="M44 50h112l-6 20H50z" fill={PURPLE} />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${50 + i * 20} 70a10 10 0 0 0 20 0`} fill={i % 2 ? "#5443c9" : PURPLE} />
      ))}
      <rect x="60" y="86" width="34" height="26" rx="4" fill={INK} stroke={LINE} />
      <rect x="106" y="86" width="34" height="54" rx="3" fill={INK} stroke={LINE} />
      {door}
    </Backdrop>
  );
}

const ART: Record<MarketScene, ReactNode> = {
  // An empty shelf with one price tag.
  "empty-shelf": (
    <Backdrop>
      <rect x="44" y="44" width="112" height="96" rx="8" fill={CARD} stroke={LINE} />
      <rect x="44" y="84" width="112" height="6" fill="#252d43" />
      <rect x="44" y="124" width="112" height="6" fill="#252d43" />
      <rect x="58" y="62" width="22" height="22" rx="4" fill={PURPLE} />
      <path d="M118 96h18l6 8-6 8h-18z" fill={AMBER} />
      <circle cx="124" cy="104" r="2.5" fill={INK} />
      <path d="M96 66h14M96 74h22" stroke="rgba(255,255,255,0.25)" strokeWidth="4" strokeLinecap="round" />
    </Backdrop>
  ),
  // A shopping bag waiting to be filled.
  "no-orders": (
    <Backdrop>
      <path d="M62 64h76l8 76H54z" fill={CARD} stroke={LINE} />
      <path d="M82 64v-8a18 18 0 0 1 36 0v8" fill="none" stroke={PURPLE} strokeWidth="6" strokeLinecap="round" />
      <circle cx="82" cy="76" r="4" fill={PURPLE} />
      <circle cx="118" cy="76" r="4" fill={PURPLE} />
      <rect x="86" y="96" width="28" height="20" rx="4" fill="none" stroke={GREEN} strokeWidth="4" strokeDasharray="5 4" />
    </Backdrop>
  ),
  // A magnifier over a price tag: nothing at this address.
  "not-found": (
    <Backdrop>
      <path d="M48 62h60l20 24-20 24H48z" fill={CARD} stroke={LINE} />
      <circle cx="60" cy="86" r="5" fill={INK} />
      <path d="M74 78h28M74 92h18" stroke="rgba(255,255,255,0.3)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="128" cy="98" r="22" fill={INK} stroke={PURPLE} strokeWidth="7" />
      <path d="M121 91l14 14M135 91l-14 14" stroke={RED} strokeWidth="5" strokeLinecap="round" />
      <path d="M144 114l14 14" stroke={PURPLE} strokeWidth="9" strokeLinecap="round" />
    </Backdrop>
  ),
  // A cloud with a broken link: couldn't reach Hallos.
  offline: (
    <Backdrop>
      <path d="M62 108a22 22 0 0 1 4-43 30 30 0 0 1 57-6 24 24 0 0 1 15 49z" fill={CARD} stroke={LINE} />
      <path d="M80 88l-6 6a8 8 0 0 0 11 11l6-6" fill="none" stroke={BLUE} strokeWidth="6" strokeLinecap="round" />
      <path d="M120 82l6-6a8 8 0 0 0-11-11l-6 6" fill="none" stroke={BLUE} strokeWidth="6" strokeLinecap="round" />
      <path d="M96 76l-4-8M104 92l4 8M90 84h-8M110 84h8" stroke={AMBER} strokeWidth="4" strokeLinecap="round" />
    </Backdrop>
  ),
  // Door swung open: start selling.
  "open-store": (
    <Shop
      door={
        <>
          <path d="M106 86l22 8v46h-22z" fill={GREEN} opacity="0.9" />
          <rect x="64" y="94" width="12" height="12" rx="2" fill={AMBER} />
        </>
      }
    />
  ),
  // A clock on the door: in review.
  "in-review": (
    <Shop
      door={
        <>
          <circle cx="123" cy="108" r="11" fill={CARD} stroke={BLUE} strokeWidth="4" />
          <path d="M123 102v7l5 3" stroke={BLUE} strokeWidth="3" strokeLinecap="round" fill="none" />
        </>
      }
    />
  ),
  // A closed sign on the door.
  closed: (
    <Shop
      door={
        <>
          <path d="M112 96l11-10 11 10" stroke="rgba(255,255,255,0.4)" strokeWidth="2" fill="none" />
          <rect x="108" y="96" width="30" height="14" rx="3" fill={RED} />
          <path d="M114 103h18" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </>
      }
    />
  ),
  // A lens over empty cards: no search results.
  "no-results": (
    <Backdrop>
      <rect x="46" y="50" width="48" height="58" rx="8" fill={CARD} stroke={LINE} />
      <rect x="104" y="50" width="48" height="58" rx="8" fill={CARD} stroke={LINE} opacity="0.6" />
      <path d="M56 92h28M56 100h18M114 92h28" stroke="rgba(255,255,255,0.2)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="112" cy="104" r="20" fill={INK} stroke={PURPLE} strokeWidth="7" />
      <path d="M126 118l14 14" stroke={PURPLE} strokeWidth="9" strokeLinecap="round" />
      <path d="M106 104h12" stroke={AMBER} strokeWidth="4" strokeLinecap="round" />
    </Backdrop>
  ),
};

export function EmptyScene({ kind, ...rest }: Omit<EmptyStateProps, "art" | "testId"> & { kind: MarketScene }) {
  return <EmptyState {...rest} art={ART[kind]} testId={`market-empty-${kind}`} />;
}

/** Couldn't load: the offline scene with a retry. */
export function LoadFailed({ title, error, retry, layout = "section" }: { title: string; error: unknown; retry: () => void; layout?: "page" | "section" }) {
  return (
    <EmptyScene
      layout={layout}
      heading={layout === "page" ? "h1" : "p"}
      kind="offline"
      title={title}
      text={error instanceof Error ? error.message : "Check your connection and try again."}
      action={<SecondaryButton onClick={retry}>Try again</SecondaryButton>}
    />
  );
}

/** Not found, with a way back. */
export function NotFound({ title, text, href, cta }: { title: string; text: string; href: string; cta: string }) {
  return <EmptyScene layout="page" heading="h1" kind="not-found" title={title} text={text} action={<LinkButton href={href}>{cta}</LinkButton>} />;
}

/** A query's "missing" (404/403) or "couldn't load" page. */
export function QueryFailed({ error, missing, retry, failTitle }: { error: unknown; missing: { title: string; text: string; href: string; cta: string }; retry: () => void; failTitle: string }) {
  const status = (error as { status?: number | null } | null)?.status;
  return status === 404 || status === 403 ? <NotFound {...missing} /> : <LoadFailed layout="page" title={failTitle} error={error} retry={retry} />;
}

/** Before launch: the shoppers band, then what's coming. */
export function MarketClosed() {
  return (
    <div className="pb-6">
      <MarketHero />
      <div className="mx-auto max-w-md text-center">
        <h1 className="text-[24px] font-semibold leading-tight tracking-tight text-white sm:text-[28px]">The marketplace isn’t open yet</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-white/60">Soon you’ll be able to buy from creators on Hallos and open your own store. We’ll let you know.</p>
        <div className="mt-7 flex justify-center [&>*]:w-full sm:[&>*]:w-auto">
          <LinkButton href="/dashboard">Back to Hallos</LinkButton>
        </div>
      </div>
    </div>
  );
}

const HERO_IMAGES = {
  pair: "https://res.cloudinary.com/dblsgkbk4/image/upload/v1797692066/image_20_djdljo.png",
  centre: "https://res.cloudinary.com/dblsgkbk4/image/upload/v1797692130/c33ebab4a154bad8af9715cb91259180_1_ftb2k9.png",
  side: "https://res.cloudinary.com/dblsgkbk4/image/upload/v1797692131/image_19_kccm8o.png",
};

/**
 * The shoppers band from the design: three flat panels, the middle shopper's
 * head rising above the card. Decorative, so hidden from screen readers.
 * The pop-out layer starts above the card (the top padding) and is clipped
 * only at the card's bottom edge.
 */
export function MarketHero() {
  return (
    <div aria-hidden className="relative mb-7 pt-6 sm:pt-10">
      <div className="grid h-[190px] grid-cols-[1fr_1.3fr_1fr] overflow-hidden rounded-[24px] sm:h-[280px] sm:rounded-[36px] lg:h-[330px] lg:rounded-[44px]">
        <div className="relative bg-primary">
          <div className="absolute inset-x-0 bottom-0 top-[16%]">
            <Image src={HERO_IMAGES.pair} alt="" fill sizes="(min-width: 1024px) 350px, 30vw" className="object-cover object-top" />
          </div>
        </div>
        <div className="bg-[#9f7f9d]" />
        <div className="relative bg-[#6e4a73]">
          <Image src={HERO_IMAGES.side} alt="" fill sizes="(min-width: 1024px) 350px, 30vw" className="object-cover object-[70%_top] sm:object-top" />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <Image
          src={HERO_IMAGES.centre}
          alt=""
          width={607}
          height={607}
          priority
          sizes="(min-width: 1024px) 560px, 60vw"
          className="absolute left-1/2 top-0 h-[150%] w-auto max-w-none -translate-x-1/2 -translate-y-[13%]"
        />
      </div>
    </div>
  );
}
