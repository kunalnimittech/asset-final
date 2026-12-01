import { useState } from "react";

// Pagination over a list the page already has.
//
// The API sends the whole list (cached in Redis on the server, and by React
// Query in the browser), so tab counts, stats and search still see every row;
// only what's drawn is cut to one page. Moving between pages never refetches.
//
//   const page = usePage(shown, { reset: `${tab}|${search}` });
//   <Table rows={page.rows} />
//   <Pager page={page} noun="requests" />   (components/Pager.jsx)
//
// `reset`: when it changes (a new tab, filter or search), go back to page 1.

export const PAGE_SIZE = 20;

export function usePage(rows, { size = PAGE_SIZE, reset = "" } = {}) {
  const [state, setState] = useState({ page: 1, reset });
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / size));
  // A new filter starts at page 1; a list that shrank (rows removed) keeps a real page.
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
