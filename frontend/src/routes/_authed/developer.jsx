import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Code2, Download, Search } from "lucide-react";
import { guard } from "../../lib/guard";
import { openapiQuery } from "../../queries/openapi";
import "../../features/requests/requests.css";
import "../../features/developer/developer.css";

export const Route = createFileRoute("/_authed/developer")({
  beforeLoad: guard("developer"),
  loader: ({ context }) => context.queryClient.prefetchQuery(openapiQuery()),
  component: DeveloperPage,
});

const ICON = { size: 16, strokeWidth: 1.75 };

/** The small markdown the descriptions use: **bold**, `code`, and - bullets. */
function Text({ children }) {
  const blocks = useMemo(() => {
    const out = [];
    let list = null;
    for (const line of String(children ?? "").split("\n")) {
      const bullet = line.match(/^[-*]\s+(.*)/);
      if (bullet) {
        (list ??= []).push(bullet[1]);
        continue;
      }
      if (list) {
        out.push({ list });
        list = null;
      }
      if (line.trim()) out.push({ p: line });
    }
    if (list) out.push({ list });
    return out;
  }, [children]);

  const inline = (s) =>
    s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) => {
      if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
      if (part.startsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
      return part;
    });

  return blocks.map((b, i) =>
    b.list ? (
      <ul key={i}>
        {b.list.map((li, j) => (
          <li key={j}>{inline(li)}</li>
        ))}
      </ul>
    ) : (
      <p key={i}>{inline(b.p)}</p>
    ),
  );
}

/** A request or response body, as a list of fields. */
function Shape({ schema, spec, depth = 0 }) {
  if (!schema) return null;
  if (schema.$ref) {
    const name = schema.$ref.split("/").pop();
    if (depth > 1) return <span className="dev__type">{name}</span>;
    return <Shape schema={spec.components.schemas[name]} spec={spec} depth={depth + 1} />;
  }
  if (schema.type === "array") {
    return (
      <p className="muted">
        A list of <Shape schema={schema.items} spec={spec} depth={depth + 1} />
      </p>
    );
  }
  if (schema.type !== "object" || !schema.properties) return <span className="dev__type">{schema.type ?? "value"}</span>;

  const required = new Set(schema.required ?? []);
  return (
    <ul className="dev__fields">
      {Object.entries(schema.properties).map(([name, p]) => {
        const kind = p.$ref ? p.$ref.split("/").pop() : p.type === "array" ? `${p.items?.$ref?.split("/").pop() ?? p.items?.type ?? "value"}[]` : (p.type ?? "value");
        const note = [p.enum && `one of ${p.enum.join(", ")}`, p.nullable && "may be empty", p.description].filter(Boolean).join(" · ");
        return (
          <li key={name}>
            <code>{name}</code> <span className="dev__type">{kind}</span>
            {required.has(name) && <span className="dev__req">required</span>}
            {note && <span className="dev__note">{note}</span>}
          </li>
        );
      })}
    </ul>
  );
}

function Operation({ path, method, op, spec }) {
  const body = op.requestBody?.content?.["application/json"]?.schema;
  const form = op.requestBody?.content?.["multipart/form-data"];
  const returns = Object.values(op.responses ?? {})[0]?.content?.["application/json"]?.schema;

  return (
    <section className="panel dev__op">
      <div className="panel__head">
        <h2 className="dev__line">
          <span className="dev__method" data-m={method}>
            {method.toUpperCase()}
          </span>
          <code className="dev__path">/api{path}</code>
        </h2>
        <p>{op.summary}</p>
      </div>
      <div className="panel__body dev__body">
        <Text>{op.description}</Text>

        {op.parameters?.length > 0 && (
          <>
            <h3>In the address</h3>
            <ul className="dev__fields">
              {op.parameters.map((p) => (
                <li key={p.name}>
                  <code>{p.name}</code> <span className="dev__type">in {p.in}</span>
                  {p.description && <span className="dev__note">{p.description}</span>}
                </li>
              ))}
            </ul>
          </>
        )}

        {body && (
          <>
            <h3>What you send</h3>
            <Shape schema={body} spec={spec} />
          </>
        )}
        {form && (
          <>
            <h3>What you send</h3>
            <p className="muted">
              A file, as <code>multipart/form-data</code> in the field <code>file</code>.
            </p>
          </>
        )}
        {returns && (
          <>
            <h3>What comes back</h3>
            <Shape schema={returns} spec={spec} />
          </>
        )}

        <h3>Answers</h3>
        <ul className="dev__codes">
          {Object.entries(op.responses ?? {}).map(([code, r]) => (
            <li key={code}>
              <b data-ok={Number(code) < 400 || undefined}>{code}</b> {r.description}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Every endpoint this app talks to, drawn from the server's own description. */
function DeveloperPage() {
  const spec = useQuery(openapiQuery());
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");

  const groups = useMemo(() => {
    const s = spec.data;
    if (!s) return [];
    const byTag = new Map((s.tags ?? []).map((t) => [t.name, { ...t, ops: [] }]));
    for (const [path, methods] of Object.entries(s.paths ?? {})) {
      for (const [method, op] of Object.entries(methods)) {
        for (const name of op.tags ?? []) byTag.get(name)?.ops.push({ path, method, op });
      }
    }
    return [...byTag.values()].filter((g) => g.ops.length);
  }, [spec.data]);

  const q = search.trim().toLowerCase();
  const shown = groups
    .filter((g) => tab === "all" || g.name === tab)
    .map((g) => ({ ...g, ops: q ? g.ops.filter((o) => `${o.method} ${o.path} ${o.op.summary}`.toLowerCase().includes(q)) : g.ops }))
    .filter((g) => g.ops.length);
  const total = groups.reduce((n, g) => n + g.ops.length, 0);

  return (
    <>
      <div className="page-head page-head--action">
        <div>
          <h1>Developer</h1>
          <p>Every endpoint this app talks to, what it needs, and who may call it. Written by the server itself, so it can't drift from the code.</p>
        </div>
        <a href="/api/openapi.json" className="btn" download>
          <Download {...ICON} />
          openapi.json
        </a>
      </div>

      {spec.isPending && <p className="muted">Loading the API description…</p>}
      {spec.isError && <p className="form-error">{spec.error.message}</p>}

      {spec.data && (
        <>
          <div className="picker-bar">
            <div className="chips" role="tablist" aria-label="Modules">
              <button type="button" role="tab" aria-selected={tab === "all"} className="chip" onClick={() => setTab("all")}>
                Everything
                <span className="chip__count">{total}</span>
              </button>
              {groups.map((g) => (
                <button key={g.name} type="button" role="tab" aria-selected={tab === g.name} className="chip" onClick={() => setTab(g.name)}>
                  {g.name}
                  <span className="chip__count">{g.ops.length}</span>
                </button>
              ))}
            </div>
            <div className="picker-bar__tools">
              <label className="search">
                <Search {...ICON} />
                <input type="search" placeholder="Path or what it does" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search the API" />
              </label>
            </div>
          </div>

          {shown.length === 0 && (
            <div className="empty">
              <span className="empty__icon">
                <Code2 size={20} strokeWidth={1.75} />
              </span>
              <strong>Nothing matches “{search.trim()}”</strong>
              <span>Try a path like /requests, or a word like stock.</span>
            </div>
          )}

          {shown.map((g) => (
            <div key={g.name} className="dev__group">
              <div className="dev__groupHead">
                <h2>{g.name}</h2>
                <p>{g.description}</p>
              </div>
              {spec.data["x-diagrams"]?.[g.name] && !q && <pre className="dev__diagram">{spec.data["x-diagrams"][g.name].trim()}</pre>}
              {g.ops.map(({ path, method, op }) => (
                <Operation key={`${method}${path}`} path={path} method={method} op={op} spec={spec.data} />
              ))}
            </div>
          ))}
        </>
      )}
    </>
  );
}
