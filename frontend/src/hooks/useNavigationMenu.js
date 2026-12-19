import { useLayoutEffect, useRef } from "react";

export function useNavigationMenu(open, setOpen) {
  const panel = useRef(null);
  const toggle = useRef(null);
  useLayoutEffect(() => {
    if (!open) return;
    const menu = panel.current;
    const trigger = toggle.current;
    const desktop = window.matchMedia("(min-width: 48rem)");
    const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
    function cycle(event) {
      if (event.key !== "Tab") return;
      const items = [...menu.querySelectorAll("a[href],button:not(:disabled)")].filter(el => el.getClientRects().length);
      const first = items[0], last = items.at(-1);
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    menu.querySelector("button")?.focus();
    menu.addEventListener("keydown", cycle);
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      menu.removeEventListener("keydown", cycle);
      desktop.removeEventListener("change", closeOnDesktop);
      if (!desktop.matches) trigger?.focus({ preventScroll: true });
    };
  }, [open, setOpen]);
  return { panel, toggle };
}
