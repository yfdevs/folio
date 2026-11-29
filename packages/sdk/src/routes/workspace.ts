import { Router, type Router as ExpressRouter } from "express";
import type { createWorkspaceApi } from "../workspace/api";

export type WorkspaceApi = ReturnType<typeof createWorkspaceApi>;

/** Keep public v1 and UI protocols on the same business commit path. */
export function createWorkspaceRouter(workspace: WorkspaceApi): ExpressRouter {
  const router = Router();
  router.use(async (req, res) => {
    // Express removes the mount prefix from req.url; preserve the protocol URL.
    await workspace.handle(req, res, req.originalUrl);
  });
  return router;
}
