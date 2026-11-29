const GAP = 6;
const EDGE = 10;

/**
 * Vertical placement for a `position: fixed` popover next to `rect`. Uses the visual viewport,
 * which shrinks when a phone keyboard opens while `innerHeight` does not.
 */
export function getPopoverPlacement(rect, height, win, { minHeight = 120 } = {}) {
  const viewportTop = win.visualViewport?.offsetTop ?? 0;
  const viewportHeight = win.visualViewport?.height ?? win.innerHeight;
  const viewportBottom = viewportTop + viewportHeight;
  const spaceBelow = viewportBottom - rect.bottom - EDGE;
  const spaceAbove = rect.top - viewportTop - EDGE;
  const openUpward = spaceBelow < height && spaceAbove > spaceBelow;
  const room = Math.max(minHeight, (openUpward ? spaceAbove : spaceBelow) - GAP);
  const maxHeight = Math.min(height, room, viewportHeight - EDGE * 2);

  if (openUpward) {
    return { openUpward, maxHeight, bottom: win.innerHeight - rect.top + GAP };
  }
  const top = Math.max(
    viewportTop + EDGE,
    Math.min(rect.bottom + GAP, viewportBottom - maxHeight - EDGE)
  );
  return { openUpward, maxHeight, top };
}
