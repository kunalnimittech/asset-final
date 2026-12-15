import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "./api";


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
        
      });
  }, [unread, link, queryClient]);
}
