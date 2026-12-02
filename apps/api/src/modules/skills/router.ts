import { Elysia } from "elysia";
import { requireAdmin } from "../../middleware/auth-guard";
import {
  deleteSkillFileQuerySchema,
  pinSkillVersionBodySchema,
  putSkillFileBodySchema,
  rollbackSkillBodySchema,
  setSkillEnabledBodySchema,
  skillFileQuerySchema,
  skillParamSchema,
  skillSourceParamSchema,
  skillVersionParamSchema,
  skillVersionQuerySchema,
  uploadSkillBodySchema,
} from "./schema";
import type { SkillsRouterDeps } from "./types";

export const createSkillsRouter = ({
  sessionResolver,
  skillsService,
  resolveScope,
}: SkillsRouterDeps) =>
  new Elysia({ prefix: "/v1/sources/:id/skills" })
    .onTransform(async ({ request }) => {
      await requireAdmin(sessionResolver, request.headers);
    })
    .get(
      "/",
      async ({ params }) => {
        const scope = await resolveScope(params.id);
        const skills = await skillsService.list({ ...scope, includeDisabled: true });

        return { skills };
      },
      { params: skillSourceParamSchema },
    )
    .post(
      "/",
      async ({ request, params, body, set }) => {
        const user = await requireAdmin(sessionResolver, request.headers);
        const scope = await resolveScope(params.id);
        const skill = await skillsService.upload(user, scope, body.files, {
          note: body.note ?? null,
          expectedVersion: body.expectedVersion,
        });

        set.status = 201;

        return { skill };
      },
      { params: skillSourceParamSchema, body: uploadSkillBodySchema },
    )
    .get(
      "/:name",
      async ({ params, query }) => {
        const scope = await resolveScope(params.id);
        const skill = await skillsService.get(
          { ...scope, includeDisabled: true },
          params.name,
          query.version,
        );

        return { skill };
      },
      { params: skillParamSchema, query: skillVersionQuerySchema },
    )
    .patch(
      "/:name",
      async ({ params, body }) => {
        const scope = await resolveScope(params.id);
        const skill = await skillsService.setEnabled(scope, params.name, body.enabled);

        return { skill };
      },
      { params: skillParamSchema, body: setSkillEnabledBodySchema },
    )
    .delete(
      "/:name",
      async ({ params, set }) => {
        const scope = await resolveScope(params.id);

        await skillsService.remove(scope, params.name);
        set.status = 204;
      },
      { params: skillParamSchema },
    )
    .get(
      "/:name/files",
      async ({ params, query }) => {
        const scope = await resolveScope(params.id);
        const file = await skillsService.readFile(
          { ...scope, includeDisabled: true },
          params.name,
          query.path,
          { version: query.version, offset: query.offset, limit: query.limit },
        );

        return { file };
      },
      { params: skillParamSchema, query: skillFileQuerySchema },
    )
    .put(
      "/:name/files",
      async ({ request, params, body }) => {
        const user = await requireAdmin(sessionResolver, request.headers);
        const scope = await resolveScope(params.id);
        const skill = await skillsService.putFile(
          user,
          scope,
          params.name,
          body.path,
          body.content,
          {
            note: body.note ?? null,
            expectedVersion: body.expectedVersion,
          },
        );

        return { skill };
      },
      { params: skillParamSchema, body: putSkillFileBodySchema },
    )
    .delete(
      "/:name/files",
      async ({ request, params, query }) => {
        const user = await requireAdmin(sessionResolver, request.headers);
        const scope = await resolveScope(params.id);
        const skill = await skillsService.deleteFile(user, scope, params.name, query.path, {
          note: query.note ?? null,
          expectedVersion: query.expectedVersion,
        });

        return { skill };
      },
      { params: skillParamSchema, query: deleteSkillFileQuerySchema },
    )
    .get(
      "/:name/versions",
      async ({ params }) => {
        const scope = await resolveScope(params.id);
        const versions = await skillsService.listVersions(scope, params.name);

        return { versions };
      },
      { params: skillParamSchema },
    )
    .post(
      "/:name/rollback",
      async ({ request, params, body }) => {
        const user = await requireAdmin(sessionResolver, request.headers);
        const scope = await resolveScope(params.id);
        const skill = await skillsService.rollback(user, scope, params.name, body.version, {
          note: body.note ?? null,
          expectedVersion: body.expectedVersion,
        });

        return { skill };
      },
      { params: skillParamSchema, body: rollbackSkillBodySchema },
    )
    .put(
      "/:name/versions/:version/pin",
      async ({ params, body, set }) => {
        const scope = await resolveScope(params.id);

        await skillsService.setPinned(scope, params.name, params.version, body.pinned);
        set.status = 204;
      },
      { params: skillVersionParamSchema, body: pinSkillVersionBodySchema },
    );
