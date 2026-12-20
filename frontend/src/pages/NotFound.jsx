import { House, TriangleAlert } from "lucide-react";
import { mapUserRole } from "../services/apiHelpers";
import { Link } from "react-router-dom";

function getBackTarget() {
  try {
    const token = localStorage.getItem("token");
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    if (!token) return { to: "/login", label: "Về trang đăng nhập" };
    const role = mapUserRole(user);
    if (!role) return {to:"/login",label:"Về trang đăng nhập"};
    if (role === "admin") return { to: "/admin", label: "Về tổng quan" };
    if (role === "doctor") return { to: "/doctor", label: "Về ca khám" };
    return { to: "/patient", label: "Về trang chủ" };
  } catch {
    return { to: "/login", label: "Về trang đăng nhập" };
  }
}

export default function NotFound() {
  const target = getBackTarget();
  return (
    <div className="min-h-screen bg-[var(--base-bg-canvas)] flex flex-col items-center justify-center p-6 text-center antialiased">
      <div className="ds-card p-10 max-w-md w-full border border-[var(--base-border-opaque)] flex flex-col items-center">
        <div className="h-20 w-20 rounded-lg bg-[var(--v2-soft)] text-[var(--base-brand-navy)] flex items-center justify-center mb-6">
          <TriangleAlert size={36} className="text-4xl" aria-hidden="true" />
        </div>
        <span className="base-tag base-tag-warning base-mono text-xs mb-3">Lỗi 404</span>
        <h1 className="text-2xl font-bold text-[var(--base-content-primary)] tracking-tight">Không tìm thấy trang</h1>
        <p className="text-xs text-[var(--base-content-secondary)] mt-2 leading-relaxed">
          Hãy kiểm tra lại đường dẫn hoặc quay về trang chính.
        </p>
        <Link
          to={target.to}
          className="base-btn base-btn-primary w-full mt-6 justify-center"
        >
          <House size={17} className="text-base" aria-hidden="true" />
          <span>{target.label}</span>
        </Link>
      </div>
    </div>
  );
}
