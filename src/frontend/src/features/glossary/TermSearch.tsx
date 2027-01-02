import { useEffect, useRef, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../shared/ui";
import styles from "./TermSearch.module.css";

interface TermSearchProps {
  q: string;
  onSearch: (q: string) => void;
}

/** The large search line of the home page and the dictionary. */
export function TermSearch({ q, onSearch }: TermSearchProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);

  // Keeps the text in step with the address on «Back» and on a click on the logo.
  useEffect(() => {
    if (inputRef.current) inputRef.current.value = q;
  }, [q]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(inputRef.current?.value.trim() ?? "");
  }

  return (
    <form role="search" className={styles.form} onSubmit={handleSubmit}>
      <input
        ref={inputRef}
        type="search"
        name="q"
        defaultValue={q}
        autoComplete="off"
        enterKeyHint="search"
        aria-label={t("dictionary.searchLabel")}
        placeholder={t("home.searchPlaceholder")}
        className={styles.input}
      />
      <Button type="submit" className={styles.button}>
        {t("dictionary.searchButton")}
      </Button>
    </form>
  );
}
