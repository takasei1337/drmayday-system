import { useEffect, useState, useSyncExternalStore } from "react";
import { LoaderCircle } from "lucide-react";
import { isBusy, subscribe } from "./activity";
import "./loading.css";

export function Loading({ page = false }) {
  return (
    <div className={page ? "v2-load-page" : "v2-load-inline"} role="status">
      <LoaderCircle aria-hidden className="v2-spinner" size={page ? 26 : 17} />
      <span>{page ? "Đang tải dữ liệu…" : "Đang tải…"}</span>
    </div>
  );
}
export function RequestProgress() {
  const busy = useSyncExternalStore(subscribe, isBusy);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (busy) {
      setVisible(true);
      return;
    }
    const timer = setTimeout(() => setVisible(false), 180);
    return () => clearTimeout(timer);
  }, [busy]);
  return visible ? <Loading /> : null;
}
