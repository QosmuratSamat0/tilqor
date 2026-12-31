import styles from "./TermLabel.module.css";

type TermLabelProps = {
  text: string;
  meaning?: string;
};

/** A Russian word or sentence with its short meaning label, for example "лук · овощ". */
export function TermLabel({ text, meaning }: TermLabelProps) {
  if (!meaning) return <>{text}</>;
  return (
    <>
      {text}
      <span className={styles.meaning}> · {meaning}</span>
    </>
  );
}
