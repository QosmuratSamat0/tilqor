import type { ReactElement } from "react";
import type { DomainEnum } from "../api/client";
import styles from "./Motif.module.css";

const HORNS =
  "M50 96V54C50 18 10 16 10 44 10 66 38 64 36 46 35 37 25 38 25 45M50 96V54C50 18 90 16 90 44 90 66 62 64 64 46 65 37 75 38 75 45";
const QUARTER =
  "M50 50V30C50 9 26 8 27 23 28 34 42 32 39 23M50 50V30C50 9 74 8 73 23 72 34 58 32 61 23";

export type MotifName = "horns" | "flower" | "shanyrak" | "diamond";

const line = {
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const SHAPES: Record<MotifName, ReactElement> = {
  horns: (
    <>
      <path d={HORNS} strokeWidth={10} {...line} />
      <path d="M50 4l9 11-9 11-9-11z" fill="currentColor" />
    </>
  ),
  flower: (
    <g strokeWidth={7} {...line}>
      {[0, 90, 180, 270].map((angle) => (
        <path key={angle} d={QUARTER} transform={`rotate(${angle} 50 50)`} />
      ))}
    </g>
  ),
  shanyrak: (
    <g strokeWidth={7} {...line}>
      <circle cx="50" cy="50" r="42" />
      <path
        d="M36 11Q50 50 36 89M50 8V92M64 11Q50 50 64 89M11 36Q50 50 89 36M8 50H92M11 64Q50 50 89 64"
        strokeWidth={5}
      />
    </g>
  ),
  diamond: (
    <>
      <path
        d="M50 4L96 50 50 96 4 50zM50 22L22 50 50 78 78 50z"
        fill="currentColor"
        fillRule="evenodd"
      />
      <path
        d="M50 36l14 14-14 14-14-14zM4 4h22L4 26zM96 4v22L74 4zM4 96V74l22 22zM96 96H74l22-22z"
        fill="currentColor"
      />
    </>
  ),
};

/** A decorative felt pattern; it carries no meaning of its own. */
export function Motif({ name, className }: { name: MotifName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true">
      {SHAPES[name]}
    </svg>
  );
}

const DOMAIN_MOTIFS: Record<DomainEnum, MotifName> = {
  it: "diamond",
  medicine: "flower",
  engineering: "shanyrak",
  everyday: "horns",
};

export function DomainMotif({
  domain,
  className,
}: {
  domain: DomainEnum;
  className?: string;
}) {
  return <Motif name={DOMAIN_MOTIFS[domain] ?? "horns"} className={className} />;
}

/** Class with the background and text colour of a topic. */
export function domainColorClass(domain: DomainEnum): string {
  return styles[domain] ?? styles.everyday;
}
