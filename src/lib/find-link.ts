/** První webový odkaz v textu. Telefony ho při sdílení posílají různě: v `url`, v `text` i s názvem stránky. */
export function findLink(...parts: (string | null | undefined)[]): string | null {
  for (const part of parts) {
    const found = /https?:\/\/[^\s<>"]+/i.exec(part ?? "")?.[0].replace(/[),.;!?]+$/, "");
    if (found && found.length <= 2000 && URL.canParse(found)) return found;
  }
  return null;
}
