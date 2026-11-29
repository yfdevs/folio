import express from "express";
import { createWorkspaceRouter, type WorkspaceApi } from "./routes/workspace";
import { handleHttpError } from "./middleware/errors";
import { serveStatic } from "./http/static";

export interface AppOptions {
  projectRoot: string;
  workspace: WorkspaceApi;
  resources?: ReturnType<typeof import("./resources/api").createResourceApi>;
  documents?: ReturnType<typeof import("./documents/api").createDocumentApi>;
}

/** HTTP application only: no sockets, files or process listeners are created here. */
export function createApp({ projectRoot, workspace, documents, resources }: AppOptions) {
  const app = express();
  app.disable("x-powered-by");
  app.get("/health", (_req, res) => {
    res.status(200).type("text/plain").send("ok");
  });
  // The protocol adapter reads bounded raw bytes itself, including non-JSON
  // Content-Types used by previous clients. Do not consume its stream twice.
  if (resources)
    app.use("/api/resources", async (req, res) => {
      await resources.handle(req, res, req.originalUrl);
    });
  if (documents)
    app.use("/api/documents", async (req, res) => {
      await documents.handle(req, res, req.originalUrl);
    });
  app.use("/api", createWorkspaceRouter(workspace));
  app.use((req, res) => serveStatic(req, res, projectRoot));
  app.use(handleHttpError);
  return app;
}
