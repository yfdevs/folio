import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { installOfflineAutoSync } from "@folio/ui/offline";
import { createWorkspaceSession } from "./workspace-session";
import { installWorkspaceTransport } from "./workspace-transport";
import { Workspace } from "./workspace";
import "./styles.css";

async function startWorkspace() {
  const session = await createWorkspaceSession(window);
  installWorkspaceTransport(window, session);
  installOfflineAutoSync();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  });

  createRoot(document.getElementById("root")!).render(
    <QueryClientProvider client={client}>
      <Workspace session={session} />
    </QueryClientProvider>,
  );
}

void startWorkspace();
