import { redirect } from "@tanstack/react-router";
import { accessFor } from "./access";


export const guard =
  (moduleKey) =>
  ({ context }) => {
    const level = accessFor(context.user, moduleKey);
    if (!level) throw redirect({ to: "/dashboard", replace: true });
    return { access: level };
  };
