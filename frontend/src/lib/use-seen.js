import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

/**
 * Opening a request or complaint counts as having seen the news about it:
 * its notifications are marked read, so the bell and the number beside the
 * menu both drop. Only fires when there is actually something unread for
 * this page, so an ordinary page view writes nothing.
 */
export function useSeen(link) {
  const queryClient = useQueryClient();
  const done = useRef(null);
  const rows = queryClient.getQueryData(["notifications"])?.rows ?? [];
  const unread = rows.some((n) => n.link === link && !n.readAt);

  useEffect(() => {
    if (!unread || done.current === link) return;
    done.current = link;
    api("/notifications/read", { method: "POST", body: { link } })
      .then((fresh) => {
        queryClient.setQueryData(["notifications"], fresh);
        queryClient.invalidateQueries({ queryKey: ["counts"] });
      })
      .catch(() => {
        /* the page still works; the badge clears on the next poll */
      });
  }, [unread, link, queryClient]);
}
