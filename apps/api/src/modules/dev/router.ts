import { Elysia } from "elysia";

export interface DevRouterDeps {
  devLogin?: () => Promise<Response>;
}

export const createDevRouter = (deps: DevRouterDeps) => {
  const router = new Elysia({ name: "alphax-dev-router" });
  const { devLogin } = deps;

  if (!devLogin) {
    return router;
  }

  return router.post("/v1/dev/login", () => devLogin());
};
