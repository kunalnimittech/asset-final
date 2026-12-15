import { useState } from "react";













export const PAGE_SIZE = 20;

export function usePage(rows, { size = PAGE_SIZE, reset = "" } = {}) {
  const [state, setState] = useState({ page: 1, reset });
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  
  const page = Math.min(state.reset === reset ? state.page : 1, pages);
  const start = (page - 1) * size;
  return {
    rows: rows.slice(start, start + size),
    page,
    pages,
    total,
    from: total ? start + 1 : 0,
    to: Math.min(start + size, total),
    setPage: (p) => setState({ page: Math.min(Math.max(1, p), pages), reset }),
  };
}
