import { useEffect, useState } from "react";
import { SheetPage } from "@folio/ui";
import { AskHost, askText } from "@folio/ui/dialogs";
import { normalizeGuestName } from "./guest-identity";
import type { WorkspaceSession } from "./workspace-session";

async function requestName(session: WorkspaceSession, initial = session.name) {
  const entered = await askText(
    "设置你的显示名称",
    "输入名称，方便协作者认出你（最多 20 字）",
    initial,
  );
  const next = normalizeGuestName(entered || "");
  if (next) {
    session.name = next;
    localStorage.setItem("tongge-name", next);
  }
  return session.name;
}

export function Workspace({ session }: { session: WorkspaceSession }) {
  const [displayName, setDisplayName] = useState(session.name);
  const [ready, setReady] = useState(Boolean(session.savedName));
  useEffect(() => {
    if (!session.savedName) {
      void requestName(session, "").then((next) => {
        setDisplayName(next);
        setReady(true);
      });
    }
  }, [session]);
  return (
    <>
      {ready && (
        <SheetPage
          sheetId={session.nodeId}
          me={{ ...session.me, user: { ...session.me.user, name: displayName } }}
          onEditName={() => {
            void requestName(session).then(setDisplayName);
          }}
        />
      )}
      <AskHost />
    </>
  );
}
