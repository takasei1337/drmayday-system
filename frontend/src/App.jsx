import { useEffect, useRef } from "react";
import { RequestProgress } from "./ds2/Loading";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import AppRoutes from "./routes/AppRoutes";

function TopLayerToaster() {
  const hostRef = useRef(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host?.showPopover) return;
    const raise = () => {
      try {
        if (host.matches(":popover-open")) host.hidePopover();
        host.showPopover();
      } catch {
        // Ignore browsers without popover top-layer support
      }
    };
    raise();
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.attributeName === "open" && m.target?.tagName === "DIALOG") {
          raise();
          break;
        }
      }
    });
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["open"],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={hostRef}
      popover="manual"
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100dvh",
        margin: 0,
        padding: 0,
        border: 0,
        background: "transparent",
        pointerEvents: "none",
        overflow: "visible",
        zIndex: 2147483647,
      }}
    >
      <Toaster
        position="top-right"
        reverseOrder={false}
        containerStyle={{ maxWidth: "calc(100vw - 24px)", zIndex: 2147483647 }}
        toastOptions={{
          duration: 3000,
          style: { maxWidth: "340px", fontSize: "13px" },
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <TopLayerToaster />
      <RequestProgress />
      <AppRoutes />
    </BrowserRouter>
  );
}