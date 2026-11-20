/** Мінімальний розбір robots.txt (RFC 9309): групи за User-agent, Allow/Disallow із * та $. */
export interface RobotsRules {
  allow: string[];
  disallow: string[];
}

export function parseRobots(text: string, ua: string): RobotsRules {
  const groups: { agents: string[]; allow: string[]; disallow: string[] }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const i = line.indexOf(":");
    if (i < 0) continue;
    const key = line.slice(0, i).trim().toLowerCase();
    const val = line.slice(i + 1).trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) groups.push((cur = { agents: [], allow: [], disallow: [] }));
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "allow") cur.allow.push(val);
    else if (key === "disallow" && val) cur.disallow.push(val);
  }
  const token = ua.split(/[\/\s]/)[0].toLowerCase();
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && token.includes(a)));
  const pick = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  return { allow: pick.flatMap((g) => g.allow), disallow: pick.flatMap((g) => g.disallow) };
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + body + (anchored ? "$" : "")).test(path);
}

/** Найдовше правило перемагає; за рівної довжини перемагає Allow. */
export function robotsAllows(rules: RobotsRules, pathWithQuery: string): boolean {
  let bestLen = -1;
  let allowed = true;
  for (const d of rules.disallow) if (matches(d, pathWithQuery) && d.length > bestLen) ((bestLen = d.length), (allowed = false));
  for (const a of rules.allow) if (a && matches(a, pathWithQuery) && a.length >= bestLen) ((bestLen = a.length), (allowed = true));
  return allowed;
}
