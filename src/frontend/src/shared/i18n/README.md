# i18n Key Convention (`kk` / `ru`)

All user-facing UI strings live in `src/shared/i18n/ru.json` and `src/shared/i18n/kk.json`.

## Key Naming Rules

- Keys are nested by feature or shared domain (`app`, `nav`, `domains`, `taskTypes`, `status`, `pagination`, `auth`, `home`, `landing`, `today`, `ornament`, `topics`, `roles`, `profile`, `tasks`, `contribute`, `review`, `my`, `dictionary`).
- Leaf key names use `camelCase` (`submitTranslation`, `acceptTermsLabel`, `emptyTitle`).
- Avoid hardcoding Russian or Kazakh strings inside `.tsx` components; always look up keys via `useTranslation()`.
- API codes are the exception to camelCase: keep the backend code verbatim in
  `feedback.warning.<code>`, `feedback.error.<code>` and `review.reasonCode.<code>`
  (for example, `feedback.error.text_too_long` and `review.reasonCode.wrong_term`).

## API feedback (TIL-36)

Warnings carry `{code, params, message}`. `feedback.ts` translates their code and
interpolates parameters; connector arrays become comma-separated text. Errors keep
their field messages plus `codes`, or `detail` plus `code`. Interpolation parameters
are keyed by field, for example `params.text_kk.max_length`.

`ApiError` keeps codes and parameters separate from field messages. The contribute,
review and own-version forms use the shared translator; an unknown code keeps the
server's message as the fallback. Review comments and moderator explanations are user
content, so only their reason codes are translated.

## Adding or changing a key

- Add every new key to **both** `ru.json` and `kk.json` in the same pull request.
  `__tests__/i18n.test.ts` fails if the key sets differ or if a `kk.json` value is empty.
- Keep the same order of keys in both files, so they are easy to compare side by side.
- Keep `{{placeholders}}` identical in both languages; only the words around them change.
- Statuses use the backend codes as keys: `submitted`, `in_review`, `accepted`,
  `rejected`, `needs_edit`.
- URLs are not texts: keep them in code (for example, the CC BY-SA 4.0 link in
  `RegisterPage.tsx`) and translate only the link text (`auth.acceptTermsLink`).

## Kazakh style (TIL-28)

- Use Kazakh words where an accepted Kazakh term exists (`Құпиясөз`, `Сүзгі`,
  `Деректер жинағы`), not Russian ones. Established international terms
  (`Инженерия`, `Медицина`, `CSV`) stay as they are.
- Use Kazakh connectors (`және`, `дегенмен`, `сонымен`), never Russian ones
  (`но`, `короче`): the platform itself warns users about them.
- Address the user politely with `Сіз` and imperative forms ending in `-ңыз / -ңіз`.

## Fallback Behaviour

- `ru.json` and `kk.json` contain the same keys, and every value is filled in.
- `i18next` is configured with `fallbackLng: "ru"` and `returnEmptyString: false`, so a
  missing or empty Kazakh value still falls back to the Russian text instead of showing
  an empty label. This is a safety net, not a way to leave Kazakh texts unfinished.

