import { Router } from "express";
import { openapi } from "./openapi.js";
import { DIAGRAMS } from "./diagrams.js";
import { requireAuth } from "../../middleware/auth.js";
import { requirePermission } from "../../lib/permissions.js";
import { isDev } from "../../config/env.js";

// /api/openapi.json  the spec, for Postman, Insomnia, Swagger, codegen
// /api/docs          the same thing as a page people can read
//
// The page is built here from the spec, with no script from anywhere else, so
// it works offline and cannot break because a CDN moved. On a live server you
// have to be signed in to read it; on your laptop it is open.

const router = Router();
const gate = isDev
  ? (_req, _res, next) => next()
  : [requireAuth, requirePermission("permissions.manage")];

router.get("/openapi.json", gate, (_req, res) => res.json(openapi()));
router.get("/docs", gate, (_req, res) => res.type("html").send(page(openapi())));

export default router;

// ---------------------------------------------------------------- rendering

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The little markdown the descriptions use: **bold**, `code`, - bullets, blank lines. */
function text(md = "") {
  const inline = (s) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  const out = [];
  let list = null;
  for (const line of md.split("\n")) {
    const bullet = line.match(/^[-*]\s+(.*)/);
    if (bullet) {
      list ??= [];
      list.push(`<li>${inline(bullet[1])}</li>`);
      continue;
    }
    if (list) {
      out.push(`<ul>${list.join("")}</ul>`);
      list = null;
    }
    if (line.trim()) out.push(`<p>${inline(line)}</p>`);
  }
  if (list) out.push(`<ul>${list.join("")}</ul>`);
  return out.join("");
}

/** A request or response body, as an indented list of fields. */
function shape(schema, spec, depth = 0) {
  if (!schema) return "";
  if (schema.$ref) {
    const name = schema.$ref.split("/").pop();
    return depth > 1 ? `<span class="t">${esc(name)}</span>` : shape(spec.components.schemas[name], spec, depth + 1);
  }
  if (schema.type === "array") return `A list of ${shape(schema.items, spec, depth + 1) || "values"}`;
  if (schema.type !== "object" || !schema.properties) return `<span class="t">${esc(schema.type ?? "value")}</span>`;
  const required = new Set(schema.required ?? []);
  const rows = Object.entries(schema.properties).map(([name, p]) => {
    const kind = p.$ref ? p.$ref.split("/").pop() : p.type === "array" ? `${p.items?.$ref?.split("/").pop() ?? p.items?.type ?? "value"}[]` : (p.type ?? "value");
    const note = [p.enum && `one of ${p.enum.join(", ")}`, p.nullable && "may be empty", p.description].filter(Boolean).join(" · ");
    return `<li><code>${esc(name)}</code> <span class="t">${esc(kind)}</span>${required.has(name) ? '<span class="req">required</span>' : ""}${note ? `<span class="note">${esc(note)}</span>` : ""}</li>`;
  });
  return `<ul class="fields">${rows.join("")}</ul>`;
}

function operation(path, method, o, spec) {
  const params = (o.parameters ?? []).map((p) => `<li><code>${esc(p.name)}</code> <span class="t">in ${esc(p.in)}</span><span class="note">${esc(p.description ?? "")}</span></li>`);
  const body = o.requestBody?.content?.["application/json"]?.schema;
  const form = o.requestBody?.content?.["multipart/form-data"];
  const answers = Object.entries(o.responses ?? {}).map(([code, r]) => `<li><b class="${code < "400" ? "ok" : "bad"}">${esc(code)}</b> ${esc(r.description ?? "")}</li>`);
  const returns = Object.values(o.responses ?? {})[0]?.content?.["application/json"]?.schema;
  return `
    <article class="op" id="${esc(method + path)}">
      <h3><span class="m m--${esc(method)}">${esc(method.toUpperCase())}</span> <code>/api${esc(path)}</code></h3>
      <p class="sum">${esc(o.summary ?? "")}</p>
      <div class="body">${text(o.description ?? "")}</div>
      ${params.length ? `<h4>In the address</h4><ul class="fields">${params.join("")}</ul>` : ""}
      ${body ? `<h4>What you send</h4>${shape(body, spec)}` : ""}
      ${form ? `<h4>What you send</h4><p>A file, as <code>multipart/form-data</code> in the field <code>file</code>.</p>` : ""}
      ${returns ? `<h4>What comes back</h4>${shape(returns, spec)}` : ""}
      <h4>Answers</h4><ul class="codes">${answers.join("")}</ul>
    </article>`;
}

function page(spec) {
  const byTag = new Map(spec.tags.map((t) => [t.name, []]));
  for (const [path, methods] of Object.entries(spec.paths)) {
    for (const [method, o] of Object.entries(methods)) {
      for (const tag of o.tags ?? ["Other"]) byTag.get(tag)?.push({ path, method, o });
    }
  }

  const nav = spec.tags
    .filter((t) => byTag.get(t.name).length)
    .map((t) => `<a href="#${esc(t.name)}">${esc(t.name)} <span>${byTag.get(t.name).length}</span></a>`)
    .join("");

  const sections = spec.tags
    .filter((t) => byTag.get(t.name).length)
    .map(
      (t) => `
      <section id="${esc(t.name)}">
        <h2>${esc(t.name)}</h2>
        <p class="lede">${esc(t.description ?? "")}</p>
        ${DIAGRAMS[t.name] ? `<pre class="dia">${esc(DIAGRAMS[t.name].trim())}</pre>` : ""}
        ${byTag
          .get(t.name)
          .map(({ path, method, o }) => operation(path, method, o, spec))
          .join("")}
      </section>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(spec.info.title)}</title>
<style>
:root{--bg:#f4f5f7;--surface:#fff;--ink:#0b0d12;--ink2:#5b6170;--ink3:#767d8b;--line:#e3e6eb;--accent:#1f5eff;--ok:#15803d;--bad:#c0262d;--wash:#f5f6f8}
@media(prefers-color-scheme:dark){:root{--bg:#0d0f13;--surface:#15171c;--ink:#f2f4f7;--ink2:#a1a7b3;--ink3:#868d9a;--line:#262a33;--accent:#4d82ff;--ok:#4ade80;--bad:#f87171;--wash:#1a1d24}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "Segoe UI",system-ui,sans-serif}
.wrap{display:grid;grid-template-columns:230px minmax(0,1fr);gap:32px;max-width:1200px;margin:0 auto;padding:32px 20px 80px}
nav{position:sticky;top:32px;align-self:start}
nav a{display:flex;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;color:var(--ink2);text-decoration:none;font-size:14px}
nav a:hover{background:var(--surface);color:var(--ink)}
nav a span{color:var(--ink3);font-variant-numeric:tabular-nums}
h1{font-size:28px;margin:0 0 6px}
h2{font-size:21px;margin:0 0 4px;scroll-margin-top:24px}
h3{display:flex;align-items:center;gap:10px;font-size:15px;margin:0 0 6px;flex-wrap:wrap}
h4{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--ink3);margin:16px 0 6px}
p{margin:6px 0}
.intro{background:var(--surface);border-radius:14px;padding:20px 22px;margin-bottom:28px;box-shadow:inset 0 0 0 1px var(--line)}
section{margin-bottom:40px}
.lede{color:var(--ink2);margin-bottom:14px}
.dia{background:var(--surface);border-radius:12px;padding:16px;overflow-x:auto;font:12.5px/1.5 Consolas,monospace;color:var(--ink2);box-shadow:inset 0 0 0 1px var(--line)}
.op{background:var(--surface);border-radius:12px;padding:18px 20px;margin:12px 0;box-shadow:inset 0 0 0 1px var(--line)}
.sum{font-weight:600;margin:0 0 8px}
.body p{color:var(--ink2)}
code{font:13px Consolas,monospace;background:var(--wash);padding:1px 5px;border-radius:5px}
.m{font:600 11px/1 Consolas,monospace;padding:5px 7px;border-radius:6px;color:#fff;letter-spacing:.04em}
.m--get{background:#15803d}.m--post{background:#1f5eff}.m--patch{background:#b45309}.m--put{background:#b45309}.m--delete{background:#c0262d}
ul{margin:4px 0;padding-left:18px}
.fields,.codes{list-style:none;padding:0}
.fields li,.codes li{padding:5px 0;border-bottom:1px dashed var(--line);font-size:13.5px}
.fields li:last-child,.codes li:last-child{border-bottom:0}
.t{color:var(--ink3);font-size:12.5px}
.req{color:var(--bad);font-size:11px;margin-left:6px}
.note{display:block;color:var(--ink3);font-size:12.5px}
.ok{color:var(--ok)}.bad{color:var(--bad)}
@media(max-width:860px){.wrap{grid-template-columns:1fr}nav{position:static;display:flex;flex-wrap:wrap;gap:4px}}
</style></head>
<body><div class="wrap">
<nav>${nav}</nav>
<main>
  <h1>${esc(spec.info.title)}</h1>
  <div class="intro">${text(spec.info.description)}<p><a href="/api/openapi.json">openapi.json</a> — the same thing for Postman, Insomnia or Swagger.</p></div>
  ${sections}
</main>
</div></body></html>`;
}
