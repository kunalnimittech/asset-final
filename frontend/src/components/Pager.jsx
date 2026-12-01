import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "./paging.css";

// The footer under a paged list. The paging itself: lib/use-page.js.

/** 1 … 4 5 6 … 12: the ends, and the pages either side of the current one. */
function pageList(page, pages) {
  const want = new Set([1, pages, page - 1, page, page + 1]);
  const out = [];
  let last = 0;
  for (let p = 1; p <= pages; p++) {
    if (!want.has(p)) continue;
    if (p - last > 1) out.push(p - last === 2 ? p - 1 : `gap-${p}`);
    out.push(p);
    last = p;
  }
  return out;
}

const ICON = { size: 16, strokeWidth: 1.75 };

export function Pager({ page, noun = "items" }) {
  const ref = useRef(null);
  if (page.pages <= 1) return null;

  const go = (p) => {
    page.setPage(p);
    // Clicked at the foot of a long list: bring its top back into view.
    const panel = ref.current?.closest(".panel") ?? ref.current;
    if (panel && panel.getBoundingClientRect().top < 0) {
      const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panel.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" });
    }
  };

  return (
    <nav ref={ref} className="pager" aria-label={`Pages of ${noun}`}>
      <p className="pager__note">
        <span className="pager__range">
          {page.from}–{page.to}
        </span>{" "}
        of {page.total} {noun}
      </p>
      <div className="pager__pages">
        <button type="button" className="pager__btn" onClick={() => go(page.page - 1)} disabled={page.page === 1} aria-label="Previous page">
          <ChevronLeft {...ICON} />
        </button>
        {pageList(page.page, page.pages).map((p) =>
          typeof p === "string" ? (
            <span key={p} className="pager__gap" aria-hidden>
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              className="pager__btn pager__num"
              aria-current={p === page.page ? "page" : undefined}
              aria-label={`Page ${p}`}
              onClick={() => go(p)}
            >
              {p}
            </button>
          ),
        )}
        <span className="pager__of">
          Page {page.page} of {page.pages}
        </span>
        <button type="button" className="pager__btn" onClick={() => go(page.page + 1)} disabled={page.page === page.pages} aria-label="Next page">
          <ChevronRight {...ICON} />
        </button>
      </div>
    </nav>
  );
}
