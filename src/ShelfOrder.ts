import { renderScreen } from "./screenHost";
import { useEffect, useId, useRef, useState } from "react";
import { Check } from "lucide-react";

export function ShelfOrder({
  value,
  wishlist,
  change,
}: {
  value: string;
  wishlist: boolean;
  change: (order: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    id = useId();
  const options = [
    ["default", wishlist ? "Purchase priority" : "Recently added"],
    ...(wishlist ? [["recent", "Recently added"]] : []),
    ["title", "Title A–Z"],
    ["author", "Author A–Z"],
  ];
  const selected = value === "recent" && !wishlist ? "default" : value;
  const label = options.find(([key]) => key === selected)?.[1];
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return renderScreen("shelf_order", {
    root,
    shelfOrderOnBlur: ((e) => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
    }) satisfies NonNullable<React.ComponentProps<"div">["onBlur"]>,
    shelfOrderOnKeyDown: ((e) => {
      if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    }) satisfies NonNullable<React.ComponentProps<"div">["onKeyDown"]>,
    trigger,
    open,
    id,
    orderTriggerOnClick: () => setOpen((v) => !v),
    label,
    whenOpen: open && {
      id,
      rowsOptions: options.map(([key, name]) => ({
        key,
        buttonAriaPressed: key === selected,
        buttonOnClick: () => {
          change(key);
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        },
        name,
        whenKeySelected: key === selected && { check: Check },
      })),
    },
  });
}
