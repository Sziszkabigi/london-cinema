"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";

/**
 * A dropdown for a multi-select filter, built on <details>/<summary> so it
 * opens and closes without JavaScript too (its checkboxes are ordinary form
 * fields, submitted with the form).
 *
 * With JavaScript: Escape closes it and returns focus to its toggle, and a
 * click or focus outside closes it. Only one menu is open at a time (the
 * parent controls `open`). `name` marks the <details> (`data-menu`), so the
 * parent can find a menu opened before hydration.
 *
 * Visually it matches the native selects next to it: same height, border,
 * chevron, and a gold border while something is selected.
 */
export function MultiSelectMenu({
  name,
  label,
  summary,
  isActive,
  open,
  onOpenChange,
  children,
}: {
  /** Identifies the menu to its parent, e.g. "area" (`data-menu`). */
  name: string;
  /** Visible label above the control, e.g. "Area". */
  label: string;
  /** The current selection, e.g. "All areas" or "North, West". */
  summary: string;
  isActive: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!open) return;
    const details = ref.current;
    const outside = (event: Event) =>
      details !== null && !details.contains(event.target as Node);
    // Pointer: close on "click", not on pointerdown or the focus change it
    // causes. Closing earlier would move the layout (on mobile the panel is
    // in the page flow) before the click lands, so it would miss its target.
    // Keyboard: close when focus moves outside (Tab past the last option).
    let pointerActive = false;
    function onPointerDown() {
      pointerActive = true;
    }
    function onClick(event: MouseEvent) {
      pointerActive = false;
      if (outside(event)) onOpenChange(false);
    }
    function onKeyDown() {
      pointerActive = false;
    }
    function onFocusIn(event: FocusEvent) {
      if (!pointerActive && outside(event)) onOpenChange(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [open, onOpenChange]);

  return (
    <div className="min-w-0 space-y-1">
      {/* The toggle says the label itself ("Area, All areas"), so this
          visible copy is hidden from screen readers. */}
      <span
        aria-hidden
        className="block text-xs font-medium tracking-wide text-muted"
      >
        {label}
      </span>
      <details
        ref={ref}
        data-menu={name}
        open={open}
        onToggle={(event) => onOpenChange(event.currentTarget.open)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && open) {
            event.preventDefault();
            onOpenChange(false);
            ref.current?.querySelector("summary")?.focus();
          }
        }}
        className="group relative"
      >
        <summary
          className={`flex h-10 w-full cursor-pointer list-none items-center justify-between gap-2 rounded-md border bg-surface pr-3 pl-3 text-sm [&::-webkit-details-marker]:hidden ${
            isActive
              ? "border-gold/60 text-foreground"
              : "border-line text-foreground/90"
          }`}
        >
          <span className="truncate">
            <span className="sr-only">{label}, </span>
            {summary}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        {/* In the page flow on small screens (inside the filter panel) and
            without JavaScript; over the content from md up with JavaScript
            (see data-dropdown-panel in globals.css). */}
        <div
          data-dropdown-panel
          className="mt-1 rounded-md border border-line bg-surface p-3"
        >
          {children}
        </div>
      </details>
    </div>
  );
}
