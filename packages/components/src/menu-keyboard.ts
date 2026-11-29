/** Shared menu/listbox keyboard behavior. Keep focus inside enabled, visible choices. */
export function navigateMenu(event: KeyboardEvent, root: HTMLElement): boolean {
  const items = [...root.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")].filter(
    (item) => item.getClientRects().length > 0,
  );
  if (!items.length) return false;
  const current = items.indexOf(document.activeElement as HTMLButtonElement);
  let next: number;
  switch (event.key) {
    case "ArrowDown":
    case "ArrowRight":
      next = (current + 1) % items.length;
      break;
    case "ArrowUp":
    case "ArrowLeft":
      next = (current - 1 + items.length) % items.length;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = items.length - 1;
      break;
    default: {
      if (
        event.key.length !== 1 ||
        event.key === " " ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.isComposing
      )
        return false;
      const query = event.key.toLocaleLowerCase();
      next = items.findIndex(
        (item, i) => i > current && item.textContent?.trim().toLocaleLowerCase().startsWith(query),
      );
      if (next < 0)
        next = items.findIndex((item) =>
          item.textContent?.trim().toLocaleLowerCase().startsWith(query),
        );
      if (next < 0) return false;
    }
  }
  event.preventDefault();
  event.stopPropagation();
  items[next].focus({ preventScroll: true });
  items[next].scrollIntoView({ block: "nearest" });
  return true;
}
