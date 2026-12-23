const allowed = ["/", "/pruvodce", "/profil", "/ucet/nove-heslo"] as const;

/** Cíl přesměrování jen z pevného seznamu, aby odkaz v e-mailu nešel zneužít. */
export function safePath(next: string | null): string {
  return allowed.find((path) => path === next) ?? "/";
}
