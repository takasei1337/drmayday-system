import { useEffect, useState, useSyncExternalStore } from "react";
import { LoaderCircle } from "lucide-react";
import { isBusy, subscribe } from "./activity";
import "./loading.css";

export function Loading({ page = false }) {
  return (
    <div className={page ? "v2-load-page" : "v2-load-bar"} role="status">
      {page && <LoaderCircle aria-hidden className="v2-spinner" size={26} />}
      <span className={page ? "" : "sr-only"}>Đang tải dữ liệu…</span>
    </div>
  );
}
export function RequestProgress() {
  const busy = useSyncExternalStore(subscribe, isBusy);
  const [finishing, setFinishing] = useState(false);
  useEffect(() => {
    if (busy) {
      setFinishing(true);
      return;
    }
    const timer = setTimeout(() => setFinishing(false), 280);
    return () => clearTimeout(timer);
  }, [busy]);
  if (busy) return <Loading />;
  return finishing ? (
    <div className="v2-load-bar is-complete" aria-hidden />
  ) : null;
}
