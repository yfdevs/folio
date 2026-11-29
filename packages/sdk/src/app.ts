import express, { type Express } from "express";
import { createWorkspaceRouter, type WorkspaceApi } from "./routes/workspace";
import { handleHttpError } from "./middleware/errors";
import { serveStatic } from "./http/static";

export interface AppOptions {
  projectRoot: string;
  webDir?: string | false;
  workspace: WorkspaceApi;
  resources?: ReturnType<typeof import("./resources/api").createResourceApi>;
  documents?: ReturnType<typeof import("./documents/api").createDocumentApi>;
}

/** HTTP application only: no sockets, files or process listeners are created here. */
export function createApp({
  projectRoot,
  webDir,
  workspace,
  documents,
  resources,
}: AppOptions): Express {
  const app = express();
  app.disable("x-powered-by");
  app.get("/health", (_req, res) => {
    res.status(200).type("text/plain").send("ok");
  });
  // The protocol adapter reads bounded raw bytes itself, including non-JSON
  // Content-Types used by previous clients. Do not consume its stream twice.
  if (resources)
    app.use("/api/drive", async (req, res) => {
      await resources.handleDrive(req, res, req.originalUrl);
    });
  if (resources)
    app.use("/api/v1/documents", async (req, res, next) => {
      try {
        const match = req.originalUrl.match(/^\/api\/v1\/documents\/([a-f0-9]{32})(.*)$/);
        if (!match) return next();
        const id = resources.contentId(match[1], "sheet");
        await workspace.handle(req, res, `/api/v1/rooms/${id}${match[2]}`);
      } catch (error) {
        next(error);
      }
    });
  if (resources)
    app.use("/api/resources", async (req, res) => {
      await resources.handle(req, res, req.originalUrl);
    });
  if (documents)
    app.use("/api/documents", async (req, res) => {
      await documents.handle(req, res, req.originalUrl);
    });
  app.use("/api", createWorkspaceRouter(workspace));
  if (webDir !== false) app.use((req, res) => serveStatic(req, res, projectRoot, webDir));
  app.use(handleHttpError);
  return app;
}
