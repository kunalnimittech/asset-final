



const SITE = import.meta.env.SITE_URL ?? "";
const NAME = "NimitTech Assets";


export function pageHead({ title, description, path, index = true }) {
  const full = title.includes(NAME) ? title : `${title} · ${NAME}`;
  return {
    meta: [{ title: full }, ...(description ? [{ name: "description", content: description }] : []), ...(index ? [] : [{ name: "robots", content: "noindex, nofollow" }])],
    links: index && path && SITE ? [{ rel: "canonical", href: `${SITE}${path}` }] : [],
  };
}
