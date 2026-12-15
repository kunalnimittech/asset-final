import { LEVEL_LABELS, moduleByKey } from "../../lib/access";


export function ModulePage({ moduleKey, access }) {
  const mod = moduleByKey(moduleKey);
  const { Icon } = mod;
  return (
    <>
      <div className="page-head">
        <h1>{mod.label}</h1>
        <p>{mod.summary}</p>
      </div>
      <section className="panel">
        <div className="empty">
          <span className="empty__icon">
            <Icon size={20} strokeWidth={1.75} />
          </span>
          <strong>Not built yet</strong>
          <span>{mod.plan ?? "Planned in a later phase."}</span>
          <span className="access-chip">{LEVEL_LABELS[access]}</span>
        </div>
      </section>
    </>
  );
}
