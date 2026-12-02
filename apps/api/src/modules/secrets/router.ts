import { Elysia } from "elysia";
import { requireAdmin } from "../../middleware/auth-guard";
import { secretParamSchema, setSecretBodySchema } from "./schema";
import type { SharedSecretsRouterDeps } from "./types";

export const createSharedSecretsRouter = ({
  sessionResolver,
  secretsService,
}: SharedSecretsRouterDeps) =>
  new Elysia({ prefix: "/v1/secrets" })
    .onTransform(async ({ request }) => {
      await requireAdmin(sessionResolver, request.headers);
    })
    .get("/", async () => ({ secrets: await secretsService.list() }))
    .put(
      "/:name",
      async ({ request, params, body }) => {
        const user = await requireAdmin(sessionResolver, request.headers);

        return { secret: await secretsService.set(user, params.name, body.value) };
      },
      { params: secretParamSchema, body: setSecretBodySchema },
    )
    .delete(
      "/:name",
      async ({ params }) => {
        await secretsService.remove(params.name);

        return { ok: true };
      },
      { params: secretParamSchema },
    );
