import { defineMiddleware } from "astro:middleware";
import { readSession } from "./lib/session.ts";

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.url.pathname === "/login") return next();
  const session = await readSession(context.cookies);
  if (!session || session.role === "customer") return context.redirect("/login");
  context.locals.staff = session;
  return next();
});
