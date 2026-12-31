import type { CurrentUser, OwnContribution, RoleEnum } from "../shared/api/client";

export function makeUser(role: RoleEnum = "participant"): CurrentUser {
  return {
    id: 1,
    username: "arman",
    email: "arman@example.com",
    display_name: "Arman",
    role,
    accepted_terms: true,
    accepted_terms_version: "1.0",
  };
}

type Status = OwnContribution["versions"][number]["status"];

/** A contribution with one version per [created_at, status] pair. */
export function makeContribution(
  id: number,
  ...versions: [createdAt: string, status?: Status][]
): OwnContribution {
  return {
    id,
    task_id: 100 + id,
    task_type: "translation",
    domain: "it",
    text_ru: `Текст ${id}`,
    meaning: "",
    created_at: versions[0][0],
    versions: versions.map(([created_at, status = "submitted"], index) => ({
      id: id * 10 + index,
      number: index + 1,
      text_kk: "Мәтін",
      status,
      decision_reasons: [],
      created_at,
    })),
  };
}
