/** Průvodce po prvním přihlášení. Účet jím musí projít, bez něj aplikace neví, co nabízet. */
export const flow = ["goals", "ingredients", "dishes", "health", "brands", "tour"] as const;
/** Ostatní jde doplnit kdykoliv z profilu. */
export const sectionIds = [...flow, "tastes", "about", "shopping", "deals"] as const;
export type SectionId = (typeof sectionIds)[number];
