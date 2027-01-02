import type { CSSProperties } from "react";
import styles from "./BigWord.module.css";

/** A Kazakh word in display size; it shrinks so that its longest part stays on one line. */
export function BigWord({ text }: { text: string }) {
  const longest = Math.max(...text.split(/[\s-]+/).map((word) => word.length));
  return (
    <div className={styles.box}>
      <p className={styles.word} style={{ "--longest": longest } as CSSProperties} lang="kk">
        {text}
      </p>
    </div>
  );
}
