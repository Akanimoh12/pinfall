"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useScroll, useTransform, type Variants } from "framer-motion";
import { LogoMark } from "@/components/Logo";

const slides = [
  { img: "/images/wick.jpg", title: "The dip", line: "Price stabs your line, then bounces.", tag: "KICK-OUT · NO SALE", tone: "text-copper border-copper" },
  { img: "/images/hold.jpg", title: "The pin", line: "It stays down. One, two, three.", tag: "THREE-COUNT · SOLD", tone: "text-cream border-cream" },
  { img: "/images/touch.jpg", title: "The old way", line: "Touch stops sell the bottom.", tag: "SOLD AT THE LOW", tone: "text-dust border-dust" },
];

const rise: Variants = {
  hidden: { opacity: 0, y: 48 },
  show: { opacity: 1, y: 0, transition: { duration: 0.8, ease: [0.2, 0.8, 0.2, 1] } },
};
const stagger: Variants = { hidden: {}, show: { transition: { staggerChildren: 0.12 } } };

function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div variants={rise} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.3 }} className={className}>
      {children}
    </motion.div>
  );
}

function HeroSlides() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % slides.length), 4800);
    return () => clearInterval(t);
  }, [i]);
  const s = slides[i];
  return (
    <div className="relative aspect-[16/11] overflow-hidden rounded-[28px] border border-edge shadow-[0_40px_120px_rgba(0,0,0,.6)]">
      <AnimatePresence mode="popLayout">
        <motion.div
          key={s.img}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.08 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 0.9 }, scale: { duration: 6, ease: "easeOut" } }}
        >
          <Image src={s.img} alt={`${s.title}: ${s.line}`} fill priority sizes="(max-width: 1024px) 100vw, 640px" className="object-cover" />
        </motion.div>
      </AnimatePresence>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-[rgba(16,10,7,.94)] to-transparent p-7">
        <AnimatePresence mode="wait">
          <motion.div key={s.title} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.45 }}>
            <div className="h-display text-[34px]">{s.title}</div>
            <div className="text-base text-sand">{s.line}</div>
          </motion.div>
        </AnimatePresence>
        <span className={`whitespace-nowrap rounded-full border px-3 py-2 font-mono text-[12px] tracking-[0.1em] ${s.tone}`}>{s.tag}</span>
      </div>
      <div className="absolute right-5 top-5 flex gap-2">
        {slides.map((x, k) => (
          <button
            key={x.title}
            aria-label={`Show ${x.title}`}
            onClick={() => setI(k)}
            className={`h-2 rounded-full transition-all duration-500 ${k === i ? "w-9 bg-copper" : "w-2 bg-cream/35"}`}
          />
        ))}
      </div>
    </div>
  );
}

function RingScene() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["-8%", "8%"]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1.15, 1.04, 1.15]);
  return (
    <section ref={ref} className="relative mt-28 flex min-h-[720px] items-center overflow-hidden">
      <motion.div className="absolute inset-0" style={{ y, scale }}>
        <Image src="/images/ring.jpg" alt="A dim wrestling ring with three ropes under a warm spotlight" fill sizes="100vw" className="object-cover" />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-r from-[rgba(20,13,9,.94)] from-30% to-[rgba(20,13,9,.2)]" />
      <Reveal className="relative mx-auto flex w-full max-w-[1280px] flex-col gap-6 px-5 md:px-8">
        <div className="kicker">Like a pin in the ring</div>
        <h2 className="h-display max-w-[760px] text-[clamp(48px,6.4vw,96px)]">
          Kick out at two?
          <br />
          <span className="text-copper">No sale.</span>
        </h2>
        <p className="max-w-[460px] text-[21px] leading-relaxed text-sand">
          Stay down for three, and it&apos;s over. The ref doesn&apos;t call a pin early. Neither do we.
        </p>
      </Reveal>
    </section>
  );
}

export default function Landing() {
  return (
    <main className="overflow-hidden">
      {/* hero */}
      <section className="mx-auto grid max-w-[1280px] items-center gap-12 px-5 pb-10 pt-16 md:px-8 lg:grid-cols-2 lg:pt-20">
        <motion.div variants={stagger} initial="hidden" animate="show" className="flex flex-col gap-7">
          <motion.div variants={rise} className="flex items-center gap-2.5 font-mono text-[13px] tracking-[0.14em] text-copper">
            <span className="h-2 w-2 animate-pulseDot rounded-full bg-copper" />
            STOP-LOSS THAT WAITS FOR THE COUNT
          </motion.div>
          <motion.h1 variants={rise} className="h-display text-[clamp(64px,9vw,132px)] leading-[0.92]">
            Wicks
            <br />
            don&apos;t
            <br />
            <span className="text-copper">count.</span>
          </motion.h1>
          <motion.p variants={rise} className="max-w-[440px] text-[21px] leading-relaxed text-sand">
            Pinfall sells only when the drop holds. One. Two. Three.
          </motion.p>
          <motion.div variants={rise} className="flex flex-wrap gap-3.5">
            <Link href="/new" className="btn-copper px-8 py-[18px] text-[17px]">
              Launch app
            </Link>
            <Link href="/arena" className="btn-ghost px-8 py-[18px] text-[17px]">
              Watch it work
            </Link>
          </motion.div>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 40, rotate: -1 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 1, delay: 0.2 }}>
          <HeroSlides />
        </motion.div>
      </section>

      {/* marquee */}
      <div className="mt-12 overflow-hidden border-y border-line py-[18px]">
        <div className="flex w-max animate-marquee gap-10 whitespace-nowrap font-display text-[30px] tracking-[0.04em] text-rope">
          {Array.from({ length: 2 }).flatMap((_, k) =>
            ["WICKS DON'T COUNT", "HOLDS DO", "ONE · TWO · THREE"].flatMap((w) => [
              <span key={`${k}-${w}`}>{w}</span>,
              <span key={`${k}-${w}-dot`} className="text-copper">
                ●
              </span>,
            ]),
          )}
        </div>
      </div>

      {/* problem */}
      <section className="mx-auto grid max-w-[1280px] items-center gap-14 px-5 pb-16 pt-32 md:px-8 lg:grid-cols-2">
        <Reveal className="flex flex-col gap-5">
          <div className="kicker">The problem</div>
          <h2 className="h-display text-[clamp(44px,5.4vw,76px)]">Your stop sold the bottom.</h2>
          <p className="max-w-[420px] text-xl leading-relaxed text-sand">Price dipped for a second. Then came right back. You didn&apos;t.</p>
        </Reveal>
        <motion.div
          initial={{ opacity: 0, scale: 0.88 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
          className="group relative overflow-hidden rounded-3xl border border-edge"
        >
          <Image src="/images/touch.jpg" alt="A one-candle wick through the stop line, sold at the very low" width={1600} height={1000} className="aspect-[16/10] w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105" />
          <span className="absolute left-5 top-5 rounded-full bg-ink/80 px-3 py-2 font-mono text-[12px] tracking-[0.1em]">TOUCH STOP · SOLD AT THE LOW</span>
        </motion.div>
      </section>

      {/* rule */}
      <section id="how" className="mx-auto max-w-[1280px] scroll-mt-24 px-5 pb-10 pt-28 md:px-8">
        <Reveal className="mb-14 flex flex-col gap-4">
          <div className="kicker">The rule</div>
          <h2 className="h-display text-[clamp(44px,5.4vw,76px)]">A sale needs a full count.</h2>
        </Reveal>
        <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.25 }} className="grid gap-5 md:grid-cols-3">
          {[
            { n: "1", t: "Draw your line", d: "The price you won't hold below." },
            { n: "2", t: "Pick the count", d: "3, 5 or 10 seconds below it." },
            { n: "3", t: "Drop holds. You're out.", d: "Bounce back first? You stay in.", hot: true },
          ].map((c) => (
            <motion.div
              key={c.n}
              variants={rise}
              whileHover={{ y: -6 }}
              className={`flex min-h-[280px] flex-col gap-4 rounded-3xl p-9 ${c.hot ? "bg-copper text-ink" : "card"}`}
            >
              <div className={`font-display text-[120px] leading-[0.8] ${c.hot ? "" : "text-copper"}`}>{c.n}</div>
              <div className="text-[26px] font-bold">{c.t}</div>
              <div className={`text-[17px] leading-relaxed ${c.hot ? "text-[#3A2213]" : "text-dust"}`}>{c.d}</div>
            </motion.div>
          ))}
        </motion.div>
      </section>

      <RingScene />

      {/* two endings */}
      <section className="mx-auto max-w-[1280px] px-5 pb-10 pt-32 md:px-8">
        <Reveal className="mb-12 flex flex-col gap-4">
          <div className="kicker">Same dip. Two endings.</div>
          <h2 className="h-display text-[clamp(44px,5.4vw,76px)]">Who&apos;s still in?</h2>
        </Reveal>
        <motion.div variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.25 }} className="grid gap-5 lg:grid-cols-2">
          {[
            { img: "/images/touch.jpg", name: "Touch stop", tag: "SOLD AT THE LOW", hot: false },
            { img: "/images/wick.jpg", name: "Pinfall", tag: "KICK-OUT · STILL IN", hot: true },
          ].map((c) => (
            <motion.div key={c.name} variants={rise} className={`group overflow-hidden rounded-3xl border bg-panel ${c.hot ? "border-copper" : "border-line"}`}>
              <Image src={c.img} alt={`${c.name}: ${c.tag.toLowerCase()}`} width={1600} height={1000} className="aspect-[16/10] w-full object-cover transition-transform duration-[1200ms] group-hover:scale-105" />
              <div className="flex flex-wrap items-center justify-between gap-3 p-7">
                <div className="text-2xl font-bold">{c.name}</div>
                <div className={`font-mono text-[13px] ${c.hot ? "text-copper" : "text-dust"}`}>{c.tag}</div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* facts */}
      <section className="mx-auto mt-28 grid max-w-[1280px] border-t border-line px-5 md:grid-cols-3 md:px-8">
        {[
          { big: "~1s", d: "Counts in real seconds." },
          { big: "2×", d: "Checked twice before it sells." },
          { big: "0", d: "Bots for you to run." },
        ].map((f, k) => (
          <Reveal key={f.big} className={`flex flex-col gap-2.5 py-10 ${k ? "md:border-l md:border-line md:pl-8" : ""}`}>
            <div className="font-display text-[64px] leading-none">{f.big}</div>
            <div className="text-[17px] text-dust">{f.d}</div>
          </Reveal>
        ))}
      </section>

      {/* try it */}
      <section className="mx-auto mt-24 max-w-[1280px] px-5 md:px-8">
        <Reveal className="grid gap-5 md:grid-cols-3">
          {[
            { href: "/faucet", k: "Step 1", t: "Grab test tokens", d: "Free mWETH + mUSDC on Unichain Sepolia." },
            { href: "/new", k: "Step 2", t: "Set a stop", d: "Your line, your count, your floor." },
            { href: "/arena", k: "Step 3", t: "Throw a wick", d: "Watch it hold. Then crash it for real." },
          ].map((s) => (
            <Link key={s.href} href={s.href} className="card group flex flex-col gap-3 p-8 transition-colors hover:border-copper">
              <div className="kicker">{s.k}</div>
              <div className="text-2xl font-bold">{s.t}</div>
              <div className="text-dust">{s.d}</div>
              <div className="mt-2 font-mono text-sm text-copper transition-transform group-hover:translate-x-1">GO →</div>
            </Link>
          ))}
        </Reveal>
      </section>

      {/* cta */}
      <section className="mx-auto mt-28 max-w-[1280px] px-5 md:px-8">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex flex-col items-start gap-7 rounded-[32px] bg-copper p-[clamp(40px,7vw,96px)] text-ink"
        >
          <h2 className="h-display text-[clamp(52px,8vw,120px)] leading-[0.9]">
            Step into
            <br />
            the ring.
          </h2>
          <Link href="/new" className="btn bg-ink px-9 py-5 text-lg text-cream">
            Set your first stop
          </Link>
        </motion.div>
      </section>

      <footer className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 pb-12 pt-16 text-sm text-mute md:px-8">
        <div className="flex items-center gap-2.5">
          <LogoMark size={22} />
          <span className="font-display text-xl tracking-[0.04em] text-cream">PINFALL</span>
        </div>
        <div className="flex flex-wrap gap-6">
          <span>Unichain Sepolia</span>
          <span>Uniswap v4</span>
          <span>Reactive</span>
        </div>
      </footer>
    </main>
  );
}
