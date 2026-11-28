import type { ReactNode } from "react";
import { ViewState } from "../components/ui/view-state";
import { formButton, primaryButton, secondaryButton } from "../components/ui/control-styles";
import { isKnownNodeKind, nodeHref } from "../lib/route";

/** An unknown kind is never opened in an editor or interpreted as a document. */
export function ResourceTypeNotice({
  id,
  kind,
  verified = false,
  blockNavigation = false,
  children,
}: {
  id: number;
  kind?: string;
  verified?: boolean;
  blockNavigation?: boolean;
  children?: ReactNode;
}) {
  const target = verified && isKnownNodeKind(kind) ? nodeHref({ id, kind }) : null;
  return (
    <ViewState
      layout="page"
      variant="error"
      title="无法在此打开该文件"
      description={
        target
          ? "此链接指向其他类型的文件，请使用对应入口打开。"
          : "当前版本暂不支持此文件类型，或无法确认文件类型。"
      }
      data-resource-type-notice
      action={
        !blockNavigation && (
          <>
            {target && (
              <a href={target} className={`${formButton} ${primaryButton}`}>
                打开对应文件
              </a>
            )}
            <a href="#/" className={`${formButton} ${secondaryButton}`}>
              返回主页
            </a>
          </>
        )
      }
    >
      {children}
    </ViewState>
  );
}
