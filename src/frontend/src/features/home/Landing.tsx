import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { DomainEnum } from "../../shared/api/client";
import { DomainMotif, Ornament, ORNAMENT_PARTS, domainColorClass } from "../../shared/ui";
import { DailyShowcase } from "../daily/DailyShowcase";
import { CONNECTORS, SAMPLE, WORDS } from "./showcaseWords";
import styles from "./Landing.module.css";

const DOMAINS: DomainEnum[] = ["it", "everyday", "medicine", "engineering"];
const STEPS = ["suggest", "review", "weight", "accept"] as const;

/** Sixteen patches around the search; the order keeps equal colours apart. */
const PATCHES = Array.from({ length: 16 }, (_, index) => {
  const domain = DOMAINS[index % 4];
  return { domain, word: WORDS[domain][Math.floor(index / 4)] };
});

function prefersCalm(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/** Calls `update` once now and then at most once per frame while the page moves. */
function useOnScroll(update: () => void) {
  const latest = useRef(update);
  useEffect(() => {
    latest.current = update;
  });
  useEffect(() => {
    let frame = 0;
    const ask = () => {
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          latest.current();
        });
      }
    };
    ask();
    window.addEventListener("scroll", ask, { passive: true });
    window.addEventListener("resize", ask);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", ask);
      window.removeEventListener("resize", ask);
    };
  }, []);
}

/** Counts up while motion is on and the tab is visible. */
function useTicks(running: boolean, delay: number): number {
  const [ticks, setTicks] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setTicks((count) => count + 1);
    }, delay);
    return () => window.clearInterval(timer);
  }, [running, delay]);
  return ticks;
}

/** The first screen: a felt carpet of words with the search in its middle. */
function Carpet({
  running,
  onToggle,
  children,
}: {
  running: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  // The words hold still while someone is typing in the search.
  const [typing, setTyping] = useState(false);
  const ticks = useTicks(running && !typing, 900);

  return (
    <section className={styles.carpet}>
      <div className={styles.centre}>
        <div onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}>
          {children}
        </div>
        <button
          type="button"
          className={styles.motionButton}
          aria-label={running ? t("landing.pause") : t("landing.play")}
          onClick={onToggle}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={running ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M7 4l13 8-13 8z"} />
          </svg>
        </button>
      </div>
      {PATCHES.map(({ domain, word }, index) => {
        // Each tick turns the next patch, in steps of seven; every third starts turned.
        const order = (index * 7) % PATCHES.length;
        const turns =
          Math.floor((ticks + PATCHES.length - 1 - order) / PATCHES.length) +
          (index % 3 === 1 ? 1 : 0);
        return (
          <div
            key={index}
            className={`${styles.patch} ${domainColorClass(domain)}`}
            data-turned={turns % 2 === 1 || undefined}
            aria-hidden="true"
          >
            <DomainMotif domain={domain} className={styles.patchMotif} />
            <div className={styles.patchWord}>
              <span>{word.ru}</span>
              <span lang="kk">{word.kk}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}

function Connectors({ running }: { running: boolean }) {
  const { t } = useTranslation();
  const current = useTicks(running, 3800) % CONNECTORS.length;
  return (
    <section className={`${styles.section} ${styles.wrap}`}>
      <h2 className={styles.heading}>{t("landing.connectorsTitle")}</h2>
      <div className={styles.stage}>
        {CONNECTORS.map((item, index) => (
          <div
            key={item.ru}
            className={styles.pair}
            data-current={index === current || undefined}
            aria-hidden={index !== current}
          >
            <p className={styles.pairRu} lang="ru">
              {item.ru}
            </p>
            <p className={styles.pairKk} lang="kk">
              {item.kk}
            </p>
            <p className={styles.example}>
              <span lang="kk">{item.exampleKk}</span>
              <small lang="ru">{item.exampleRu}</small>
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The way of a word; the ornament is drawn as the visitor scrolls. */
function Way() {
  const { t } = useTranslation();
  const ref = useRef<HTMLElement>(null);
  const [parts, setParts] = useState(0);

  useOnScroll(() => {
    if (!ref.current) return;
    const { top, height } = ref.current.getBoundingClientRect();
    const progress = (window.innerHeight * 0.35 - top) / (height - window.innerHeight * 0.75);
    const next = Math.ceil(Math.min(1, Math.max(0, progress)) * ORNAMENT_PARTS);
    setParts(prefersCalm() ? ORNAMENT_PARTS : next || 0);
  });

  return (
    <section ref={ref} className={styles.way}>
      <div className={`${styles.wrap} ${styles.wayGrid}`}>
        <div className={styles.ornament} aria-hidden="true">
          <Ornament parts={parts} className={styles.ornamentSvg} />
        </div>
        <div>
          {STEPS.map((step) => (
            <div key={step} className={styles.step}>
              <h2 className={styles.heading}>{t(`landing.${step}Title`)}</h2>
              <p>{t(`landing.${step}Text`)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Moves every second band the other way while the section passes the screen. */
function useBandMotion(ref: RefObject<HTMLDivElement | null>) {
  useOnScroll(() => {
    const runs = ref.current?.querySelectorAll<HTMLElement>("[data-run]") ?? [];
    runs.forEach((run, index) => {
      const box = (run.parentElement ?? run).getBoundingClientRect();
      const passed = (window.innerHeight - box.top) / (window.innerHeight + box.height);
      const progress = prefersCalm() ? 0 : Math.min(1, Math.max(0, passed));
      const distance = Math.max(
        0,
        Math.min(run.scrollWidth - window.innerWidth, window.innerWidth * 0.9)
      );
      const shift = index % 2 ? 1 - progress : progress;
      run.style.transform = `translateX(${-distance * shift}px)`;
    });
  });
}

function Topics() {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  useBandMotion(ref);
  return (
    <section className={`${styles.section} ${styles.topics}`}>
      <div className={styles.wrap}>
        <h2 className={styles.heading}>{t("landing.topicsTitle")}</h2>
      </div>
      <div ref={ref}>
        {DOMAINS.map((domain) => (
          <Link
            key={domain}
            to={`/dictionary?domain=${domain}`}
            className={`${styles.band} ${domainColorClass(domain)}`}
          >
            <span className={styles.bandName}>{t(`domains.${domain}`)}</span>
            <span data-run className={styles.run} aria-hidden="true">
              {WORDS[domain].map((word) => (
                <span key={word.ru} className={styles.runWord} lang="kk">
                  {word.kk}
                  <DomainMotif domain={domain} className={styles.runMotif} />
                </span>
              ))}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Sample() {
  const { t } = useTranslation();
  return (
    <section className={`${styles.section} ${styles.wrap} ${styles.sample}`}>
      <div>
        <h2 className={styles.heading}>{t("landing.sampleTitle")}</h2>
        <p className={styles.lead}>{t("landing.sampleText")}</p>
      </div>
      <div className={styles.card}>
        <span className={`${styles.cardMotif} ${domainColorClass(SAMPLE.domain)}`}>
          <DomainMotif domain={SAMPLE.domain} />
        </span>
        <div lang="ru">
          <h3 className={styles.cardRu}>{SAMPLE.ru}</h3>
          <p>{SAMPLE.definition}</p>
        </div>
        <p className={styles.cardKk} lang="kk">
          {SAMPLE.kk}
        </p>
        <p>
          {t("landing.sampleAlso")} <strong lang="kk">{SAMPLE.also}</strong>
        </p>
      </div>
    </section>
  );
}

/** The visitors' home page: `children` is the search in the middle of the carpet. */
export function Landing({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [running, setRunning] = useState(() => !prefersCalm());
  return (
    <div data-full-width="" className={styles.landing}>
      <Carpet running={running} onToggle={() => setRunning((value) => !value)}>
        {children}
      </Carpet>
      <Connectors running={running} />
      <Way />
      <Topics />
      <Sample />
      <div className={styles.wrap}>
        <DailyShowcase />
      </div>
      <section className={styles.end}>
        <div className={styles.wrap}>
          <h2 className={styles.heading}>{t("landing.endTitle")}</h2>
          <p>{t("landing.endText")}</p>
        </div>
        <div className={styles.name} aria-hidden="true">
          {t("app.brand")}
        </div>
      </section>
    </div>
  );
}
