"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * The mobile date row: scrolls sideways and keeps the selected day in view.
 *
 * Whenever the selected date changes (including on first load, e.g. from a
 * shared link to a day next week), the row scrolls so the selected pill is
 * centred. Only this row scrolls, never the page.
 */
export function DateScroller({
  selectedDate,
  children,
}: {
  selectedDate: string;
  children: ReactNode;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const isFirstRender = useRef(true);

  useEffect(() => {
    const list = listRef.current;
    const selected = list?.querySelector<HTMLElement>('[aria-current="date"]');
    if (!list || !selected) return;

    const target =
      selected.offsetLeft - (list.clientWidth - selected.offsetWidth) / 2;
    // Jump instantly on page load, or when the user prefers reduced motion;
    // otherwise animate when the user changes the date.
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    list.scrollTo({
      left: Math.max(0, target),
      behavior: isFirstRender.current || reduceMotion ? "instant" : "smooth",
    });
    isFirstRender.current = false;
  }, [selectedDate]);

  return (
    <ul
      ref={listRef}
      // `relative` makes the list the offsetParent of its items, so
      // offsetLeft is measured from the list's start.
      className="relative -mx-4 flex snap-x scroll-px-4 [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-1"
    >
      {children}
    </ul>
  );
}
