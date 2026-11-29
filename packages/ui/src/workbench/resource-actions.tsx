import { Star, Trash2 } from "@folio/components/icons";
import { AnimatedIcon } from "@folio/components/animated-icon";
import { controlFocus } from "@folio/components/styles";
import { Tooltip } from "@folio/components/tooltip";
import type { ResourceAccessStatus, WorkbenchResource } from "./workbench-library";

export function ResourceActions({
  item,
  access,
  onStar,
  onTrash,
}: {
  item: WorkbenchResource;
  access?: ResourceAccessStatus;
  onStar: () => void;
  onTrash?: () => void;
}) {
  const deleteHint = access?.canManage
    ? "移至回收站"
    : access?.managed
      ? "仅所有者可删除"
      : "此旧资源没有可验证的所有者记录";
  return (
    <div className="workbench-resource-actions flex shrink-0 items-center gap-0.5 pr-0.5">
      <Tooltip title={item.starred ? "取消收藏" : "收藏"}>
        <button
          type="button"
          aria-label={`${item.starred ? "取消收藏" : "收藏"}${item.title}`}
          aria-pressed={item.starred}
          onClick={onStar}
          className={`grid size-7 shrink-0 place-items-center rounded-md hover:bg-ui-hover ${controlFocus} ${item.starred ? "text-yellow-500" : "text-ui-muted hover:text-yellow-500"}`}
        >
          <AnimatedIcon effect="star">
            <Star size={13} fill={item.starred ? "currentColor" : "none"} />
          </AnimatedIcon>
        </button>
      </Tooltip>
      {onTrash && (
        <Tooltip title={deleteHint}>
          <button
            type="button"
            aria-label={`删除${item.title}`}
            aria-disabled={!access?.canManage}
            onClick={() => {
              if (access?.canManage) onTrash();
            }}
            className={`grid size-7 shrink-0 place-items-center rounded-md ${controlFocus} ${access?.canManage ? "text-ui-muted hover:bg-ui-danger-soft hover:text-ui-danger" : "cursor-not-allowed text-ui-muted opacity-35"}`}
          >
            <Trash2 size={14} />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
