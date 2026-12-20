import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

// Keep positions only in the current workspace, never in persistent storage.
export function usePagePosition() {
  const positions = useRef(new Map());
  const { pathname, search } = useLocation();
  const key = pathname + search;
  const previous = useRef(null);
  useLayoutEffect(() => {
    const main = document.getElementById("main-content");
    const cache = positions.current;
    const params = new URLSearchParams(search);
    const screen = JSON.stringify([pathname, params.get("recordId"), params.get("mode")]);
    const entering = previous.current !== screen;
    previous.current = screen;
    const target = entering ? cache.get(key) || 0 : main.scrollTop;
    const restore = () => { main.scrollTop = target; };
    restore();
    let observer, timer;
    function stop() {
      observer?.disconnect();
      clearTimeout(timer);
      for (const event of ["pointerdown","wheel","keydown","touchstart"]) main.removeEventListener(event,stop);
    }
    if (entering && target && main.firstElementChild) {
      observer = new ResizeObserver(restore);
      observer.observe(main.firstElementChild);
      timer = setTimeout(stop, 2500);
      for (const event of ["pointerdown","wheel","keydown","touchstart"]) main.addEventListener(event,stop);
    }
    let lastTop = main.scrollTop;
    const remember = () => { lastTop = main.scrollTop; };
    main.addEventListener("scroll", remember);
    main.addEventListener("click", remember, true);
    return () => {
      main.removeEventListener("scroll", remember);
      main.removeEventListener("click", remember, true);
      stop();
      cache.delete(key);
      cache.set(key, lastTop);
      if (cache.size > 24) cache.delete(cache.keys().next().value);
    };
  }, [key, pathname, search]);
}
