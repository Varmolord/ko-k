/**
 * Čtení cizího HTML v čase, který roste jen s délkou. Regulární výrazy typu `<script[^>]*>` na schválně
 * rozbité stránce běží minuty a zastavily by server všem.
 */

/** Malá písmena jen u ASCII, aby pozice seděly s původním textem. */
export const asciiLower = (text: string) => text.replace(/[A-Z]+/g, (s) => s.toLowerCase());

/** Vymění značky za text. Delší než `max` značka není, taková ostrá závorka zůstane. */
export function replaceTags(text: string, by: string, max: number): string {
  let out = "";
  let from = 0;
  let close = -1;
  for (let open = text.indexOf("<"); open >= 0; open = text.indexOf("<", open + 1)) {
    if (close < open) close = text.indexOf(">", open);
    if (close < 0) break;
    if (close - open - 1 > max) continue;
    out += text.slice(from, open) + by;
    from = close + 1;
    open = close;
  }
  return out + text.slice(from);
}

export type OpenTag = { name: string; start: number; end: number };

/** Otevírací značky daných jmen od pozice `at`. `lower` je stránka malými písmeny. */
export function* openTags(lower: string, names: readonly string[], at = 0): Generator<OpenTag, void, number | undefined> {
  const pattern = new RegExp(`<(${names.join("|")})(?=[\\s>/])`, "g");
  pattern.lastIndex = at;
  for (let match = pattern.exec(lower); match; match = pattern.exec(lower)) {
    const close = lower.indexOf(">", pattern.lastIndex);
    if (close < 0) return;
    const jump = yield { name: match[1]!, start: match.index, end: close + 1 };
    pattern.lastIndex = jump ?? close + 1;
  }
}

/** Vyřízne prvky i s obsahem. Neuzavřený prvek končí s koncem stránky. */
export function cut(html: string, names: readonly string[]): { rest: string; inside: { head: string; body: string }[] } {
  const lower = asciiLower(html);
  const inside: { head: string; body: string }[] = [];
  let rest = "";
  let from = 0;
  const tags = openTags(lower, names);
  for (let next = tags.next(); !next.done;) {
    const { name, start, end } = next.value;
    const close = lower.indexOf(`</${name}`, end);
    rest += `${html.slice(from, start)} `;
    if (close < 0) return { rest, inside };
    inside.push({ head: lower.slice(start, end), body: html.slice(end, close) });
    from = close;
    next = tags.next(close);
  }
  return { rest: rest + html.slice(from), inside };
}
