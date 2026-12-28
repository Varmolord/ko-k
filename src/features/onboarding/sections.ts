/** Nastavení po registraci: jen to, bez čeho aplikace nedává smysl. */
export const flow = ["ingredients", "dishes", "health"] as const;
/** Ostatní jde doplnit kdykoliv z profilu. */
export const sectionIds = [...flow, "tastes", "goals", "about", "shopping", "deals"] as const;
export type SectionId = (typeof sectionIds)[number];
