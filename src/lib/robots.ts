/** Vyhodnotí robots.txt podle RFC 9309: rozhoduje nejdelší pravidlo, při shodě povolení. */
export function isAllowedByRobots(robots: string, agent: string, path: string): boolean {
  type Group = { agents: string[]; rules: { allow: boolean; path: string }[] };
  const groups: Group[] = [];
  let current: Group | null = null;
  let collectingAgents = false;
  for (const raw of robots.slice(0, 500_000).split(/\r?\n/)) {
    const match = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(raw.replace(/#.*/, ""));
    if (!match) continue;
    const key = match[1]!.toLowerCase();
    const value = match[2]!;
    if (key === "user-agent") {
      if (!current || !collectingAgents) groups.push((current = { agents: [], rules: [] }));
      current.agents.push(value.toLowerCase());
      collectingAgents = true;
    } else if (key === "allow" || key === "disallow") {
      collectingAgents = false;
      if (current && value) current.rules.push({ allow: key === "allow", path: value });
    }
  }
  const own = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.toLowerCase().startsWith(a)));
  const rules = (own.length ? own : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  let best = { length: -1, allow: true };
  for (const rule of rules) {
    if (!matches(rule.path, path)) continue;
    if (rule.path.length > best.length || (rule.path.length === best.length && rule.allow)) best = { length: rule.path.length, allow: rule.allow };
  }
  return best.allow;
}

/** Hvězdička a koncové $ bez regulárních výrazů, aby pravidlo z cizího webu nešlo zneužít ke zpomalení. */
function matches(rule: string, path: string): boolean {
  const anchored = rule.endsWith("$");
  const parts = (anchored ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(parts[0]!)) return false;
  let at = parts[0]!.length;
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i]!;
    if (anchored && i === parts.length - 1) return path.length - part.length >= at && path.endsWith(part);
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return !anchored || parts.length > 1 || at === path.length;
}
