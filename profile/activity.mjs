// Node.js 22+ · No packages, personal tokens or third-party stats services.
// Read exactly the same public calendar that signed-out visitors can see.
import { writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const username = "amaansayed184";
const response = await fetch(
  "https://github.com/users/" + username + "/contributions",
  {
    headers: {
      "User-Agent": username + "-profile",
      "Accept-Language": "en-US",
    },
    signal: AbortSignal.timeout(25000),
  },
);
if (!response.ok) throw new Error("Calendar returned HTTP " + response.status);
const html = await response.text();
const header = html.match(
  /id="js-contribution-activity-description"[^>]*>\s*([\d,]+)\s+contributions?\s+in the last year/i,
);
const counts = new Map(
  Array.from(
    html.matchAll(
      /<tool-tip\b[^>]*\bfor="(contribution-day-component-[\d-]+)"[^>]*>\s*(No|[\d,]+) contributions? on /gi,
    ),
    (m) => [m[1], Number(m[2].replaceAll(",", "").replace(/^No$/i, "0"))],
  ),
);
const days = [];
for (const cell of html.matchAll(
  /<td\b[^>]*\bdata-date="(\d{4}-\d\d-\d\d)"[^>]*>/g,
)) {
  const id = cell[0].match(/\bid="(contribution-day-component-[\d-]+)"/)?.[1];
  const count = counts.get(id);
  assert(Number.isSafeInteger(count) && count >= 0, "Missing calendar data");
  days.push({ date: cell[1], count });
}
days.sort((a, b) => a.date.localeCompare(b.date));
// Fail closed if GitHub changes its markup. Never publish a partial graph.
assert(days.length >= 365 && days.length <= 373);
let total = 0,
  active = 0,
  run = 0,
  best = 0;
for (const [i, day] of days.entries()) {
  if (i)
    assert.equal(Date.parse(day.date) - Date.parse(days[i - 1].date), 86400000);
  total += day.count;
  if (day.count) {
    active++;
    best = Math.max(best, ++run);
  } else run = 0;
}
assert(
  header && total === Number(header[1].replaceAll(",", "")),
  "Calendar total mismatch",
);
// A week per column, ending with the most recent 26 weeks.
const columns = [];
const recent = days.slice(-26 * 7);
for (let j = 0; j < recent.length; j += 7)
  columns.push(recent.slice(j, j + 7).reduce((s, d) => s + d.count, 0));
const peak = Math.max(1, ...columns);
const stamp = new Date(days.at(-1).date).toLocaleDateString("en-GB", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const render = (dark) => {
  const bg = dark ? "#0d1826" : "#f6f9ff",
    edge = dark ? "#253a51" : "#cfdef1";
  const ink = dark ? "#e7f4ff" : "#0d2443",
    muted = dark ? "#acbfd9" : "#425772";
  const accent = dark ? "#73c4ff" : "#124fbc";
  const text = (x, y, size, color, v, w = 500) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    size +
    '" font-weight="' +
    w +
    '" fill="' +
    color +
    '">' +
    v +
    "</text>";
  const card = (title, body) => {
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 528 189" width="528" height="189" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Arial,sans-serif" role="img"><title>' +
      title +
      "</title>" +
      "<style>@media(prefers-reduced-motion:no-preference){path{animation:rise .48s ease-out backwards;transform-origin:0 156px}@keyframes rise{from{transform:scaleY(.06);opacity:.4}}}</style>" +
      '<rect x="1" y="1" width="526" height="187" rx="19" fill="' +
      bg +
      '" stroke="' +
      edge +
      '" stroke-width="1.6"/>' +
      body +
      "</svg>\n"
    );
  };
  let summary = text(33, 43, 21, muted, "Year to " + stamp);
  for (const [x, n, label] of [
    [33, total, "Contributions"],
    [209, active, "Active days"],
    [354, best + "d", "Best streak"],
  ])
    summary += text(x, 111, 48, ink, n, 650) + text(x, 150, 20, muted, label);
  let chart = text(33, 43, 21, muted, "Weekly contributions · Last 26 weeks");
  columns.forEach((count, i) => {
    const h = Math.max(1, Math.round((9 * count) / peak));
    if (!count)
      chart +=
        '<rect x="' +
        (34 + i * 18) +
        '" y="149" width="14" height="7" rx="1" fill="' +
        edge +
        '"/>';
    else
      chart +=
        '<path fill="none" stroke="' +
        (count === peak ? accent : dark ? "#408aff" : "#3276df") +
        '" stroke-width="14" stroke-dasharray="7 3" style="animation-delay:' +
        22 * i +
        'ms" d="M' +
        (41 + i * 18) +
        " 156v-" +
        h * 10 +
        '"/>';
  });
  return {
    activity: card(
      "Year to " +
        stamp +
        " · " +
        total +
        " contributions · " +
        active +
        " active days · longest streak " +
        best +
        " days",
      summary,
    ),
    weeks: card(
      "Weekly contributions · Last 26 weeks · " + columns.join(", "),
      chart,
    ),
  };
};
for (const theme of ["light", "dark"]) {
  for (const [name, svg] of Object.entries(render(theme === "dark")))
    await writeFile(
      new URL("./" + name + "-" + theme + ".svg", import.meta.url),
      svg,
    );
}
console.log({ stamp, total, active, best });
