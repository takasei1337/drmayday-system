import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import apiClient from "../../services/apiClient";

export default function LoginPage() {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    const cleanPhone = phone.replace(/\s+/g, "").trim();
    if (!cleanPhone || !password) {
      toast.error("Vui lòng nhập đầy đủ Số điện thoại và Mật khẩu!");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post("/auth/login", {
        phone: cleanPhone,
        password,
      });
      const { token, user_info, user } = res.data || {};
      const finalUser = user_info || user || {};
      const roleId = Number(finalUser?.role_id);
      const mappedRole =
        finalUser?.role_name === "admin" || roleId === 1
          ? "admin"
          : finalUser?.role_name === "bac_si" || finalUser?.role_name === "dieu_duong" || roleId === 2 || roleId === 3
          ? "doctor"
          : "patient";

      localStorage.setItem("token", token);
      localStorage.setItem(
        "user",
        JSON.stringify({
          ...finalUser,
          role: mappedRole,
        })
      );
      toast.success(`Xin chào ${finalUser?.full_name || cleanPhone}!`);

      if (mappedRole === "admin") navigate("/admin");
      else if (mappedRole === "doctor") navigate("/doctor");
      else navigate("/patient");
    } catch {
      // Error toast already handled by apiClient interceptor
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Mobile Branding Header */}
      <div className="lg:hidden flex items-center gap-3 mb-6">
        <img
          src="/images/logo/drmayday-logo.png"
          alt="DrMayDay"
          className="h-10 w-auto object-contain"
        />
      </div>

      <div>
        <h2 className="text-2xl font-bold text-[var(--base-brand-navy)] tracking-tight">Đăng nhập</h2>
      </div>

      {/* Form */}
      <form onSubmit={handleLogin} autoComplete="off" className="space-y-4">
        <div>
          <label className="base-label-sm text-[var(--base-content-secondary)] block mb-1">
            Số điện thoại
          </label>
          <div className="relative">
            <span className="isax icon-call text-base absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--base-content-tertiary)]"></span>
            <input
              type="text"
              name="login_phone"
              autoComplete="off"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0912 345 678"
              className="base-input !pl-10 text-xs rounded-2xl"
              required
            />
          </div>
        </div>

        <div>
          <label className="base-label-sm text-[var(--base-content-secondary)] block mb-1">
            Mật khẩu
          </label>
          <div className="relative">
            <span className="isax icon-lock text-base absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--base-content-tertiary)]"></span>
            <input
              type={showPassword ? "text" : "password"}
              name="login_password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="base-input !pl-10 !pr-10 text-xs rounded-2xl"
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--base-content-tertiary)] hover:text-gray-900 cursor-pointer"
            >
              <span className={`isax ${showPassword ? "icon-eye" : "icon-eye-slash"} text-base`}></span>
            </button>
          </div>
          <div className="flex justify-end mt-2">
            <Link
              to="/forgot-password"
              className="text-xs text-[var(--base-brand-blue)] hover:underline"
            >
              Quên mật khẩu?
            </Link>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="base-btn base-btn-primary w-full py-3 text-xs font-bold justify-center cursor-pointer mt-2 disabled:opacity-60"
        >
          <span>{submitting ? "Đang xác thực..." : "Đăng nhập"}</span>
        </button>
      </form>

      <div className="pt-3 border-t border-[var(--base-border-opaque)] space-y-3 text-center text-xs text-[var(--base-content-secondary)]">
        <div>
          Chưa có hồ sơ bệnh nhân?{" "}
          <Link to="/register" className="text-[var(--base-brand-blue)] font-bold hover:underline">
            Đăng ký hồ sơ khám mới
          </Link>
        </div>

        <Link
          to="/emergency-triage"
          className="w-full py-2.5 px-4 rounded-2xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
        >
          <span className="isax-b icon-danger text-sm text-rose-600"></span>
          <span>Cấp cứu 115 — Sàng lọc phản vệ khẩn cấp</span>
        </Link>
      </div>
    </div>
  );
}
