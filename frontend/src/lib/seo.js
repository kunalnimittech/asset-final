// Per-page <head> for TanStack Router's `head` option (rendered by
// <HeadContent /> in __root.jsx). The site-wide tags (description, Open Graph,
// structured data) live in index.html, so link previews work without JavaScript.

const SITE = import.meta.env.SITE_URL ?? "";
const NAME = "NimitTech Assets";

/**
 * @param {object} o
 * @param {string} o.title     the page's own title; " · NimitTech Assets" is added unless it already names the app
 * @param {string} [o.path]    public path for the canonical link, e.g. "/signup"
 * @param {boolean} [o.index]  false = keep out of search results (noindex)
 */
export function pageHead({ title, path, index = true }) {
  const full = title.includes(NAME) ? title : `${title} · ${NAME}`;
  return {
    meta: [{ title: full }, ...(index ? [] : [{ name: "robots", content: "noindex, nofollow" }])],
    links: path && SITE ? [{ rel: "canonical", href: `${SITE}${path}` }] : [],
  };
}
