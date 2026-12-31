import { useTranslation } from "react-i18next";
import styles from "./Ornament.module.css";

export const ORNAMENT_PARTS = 10;

const HORN = "M100 94V60C100 22 56 20 57 46 58 66 84 63 79 47";
const MIRROR = "translate(200 0) scale(-1 1)";

/** Eight horns around the centre, then the corner diamonds and the frame. */
const PARTS = [
  ...[0, 180, 90, 270].flatMap((angle) =>
    ["", ` ${MIRROR}`].map((mirror) => ({
      d: HORN,
      transform: `rotate(${angle} 100 100)${mirror}`,
      accent: false,
    }))
  ),
  {
    d: "M34 22l12 12-12 12-12-12zM166 22l12 12-12 12-12-12zM166 154l12 12-12 12-12-12zM34 154l12 12-12 12-12-12z",
    transform: undefined,
    accent: true,
  },
  {
    d: "M20 6H180A14 14 0 0 1 194 20V180A14 14 0 0 1 180 194H20A14 14 0 0 1 6 180V20A14 14 0 0 1 20 6Z",
    transform: undefined,
    accent: true,
  },
];

export interface OrnamentProps {
  /** Number of drawn parts; more than ten leaves the ornament full. */
  parts: number;
  className?: string;
}

export function Ornament({ parts, className = "" }: OrnamentProps) {
  const { t } = useTranslation();
  const drawn = Math.min(Math.max(parts, 0), ORNAMENT_PARTS);

  return (
    <svg
      className={`${styles.ornament} ${className}`.trim()}
      viewBox="0 0 200 200"
      role="img"
      aria-label={t("ornament.label", { done: drawn, total: ORNAMENT_PARTS })}
    >
      <g className={styles.ghost}>
        {PARTS.map((part, index) => (
          <path key={index} d={part.d} transform={part.transform} />
        ))}
      </g>
      {PARTS.slice(0, drawn).map((part, index) => (
        <path
          key={index}
          data-part={index + 1}
          pathLength={1}
          d={part.d}
          transform={part.transform}
          className={[
            part.accent ? styles.accent : "",
            index === drawn - 1 ? styles.latest : "",
          ]
            .filter(Boolean)
            .join(" ")}
        />
      ))}
    </svg>
  );
}
