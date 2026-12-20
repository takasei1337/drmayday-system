import { CircleX, Eye, EyeOff, LoaderCircle, LockKeyhole, Phone, TriangleAlert } from "lucide-react";
import { returnPath } from "../../utils/navigation";
import { useState, useId } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { authService } from "../../services";
import { validateVietnamesePhone } from "../../utils/validationUtils";

const IS_MOCK_MODE =
  typeof import.meta !== "undefined" &&
  import.meta.env &&
  String(import.meta.env.VITE_USE_MOCK) === "true";

const DEMO_ACCOUNTS = [
  { role: "Quản trị", phone: "0901000001", name: "ThS. Trần Minh Quân" },
  { role: "Bác sĩ", phone: "0902000001", name: "TS.BS. Nguyễn Văn Hùng" },
  { role: "Bệnh nhân", phone: "0912345678", name: "Nguyễn Thị Mai" },
];

export default function LoginPage() {
  const phoneId = useId();
  const passwordId = useId();

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const phoneCheck = validateVietnamesePhone(phone);
  const showPasswordError = passwordTouched && !password;
  const showPhoneError = phoneTouched && !phoneCheck.isValid;

  const handleLogin = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setPhoneTouched(true);
    const cleanPhone = phoneCheck.normalized;
    if (!phoneCheck.isValid) {
      document.getElementById(phoneId)?.focus();
      return;
    }
    if (!password) {
      setPasswordTouched(true);
      document.getElementById(passwordId)?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const { mappedRole } = await authService.login(cleanPhone, password);

      navigate(returnPath(new URLSearchParams(window.location.search).get("from"), mappedRole), { replace: true });
    } catch (error) {
      if (error.code === "UNSUPPORTED_ROLE") toast.error(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ds-card ds-group p-[var(--ds-card-padding)]">
      <header className="flex flex-col items-center gap-4 text-center">

        <h1 className="base-heading-h1 text-[var(--hospital-navy)]">
          Đăng nhập
        </h1>
      </header>

      <form noValidate onSubmit={handleLogin} className="ds-form">
        <div>
          <label htmlFor={phoneId} className="block base-label mb-1">
            Số điện thoại
          </label>
          <div className="relative">
            <Phone size={17} className="text-base absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" aria-hidden="true" />
            <input
              id={phoneId}
              type="tel"
              inputMode="numeric"
              name="login_phone"
              autoComplete="username"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onBlur={() => setPhoneTouched(true)}
              placeholder="Nhập số điện thoại"
              aria-invalid={showPhoneError}
              aria-describedby={showPhoneError ? phoneId + "-error" : undefined}
              className={`base-input !pl-10 text-sm ${
                showPhoneError ? "is-error" : ""
              }`}
              required
            />
          </div>
          {showPhoneError && (
            <p
              role="alert" id={phoneId + "-error"}
              className="mt-1.5 text-[12px] font-medium flex items-center gap-1.5 text-[#991B1B] ds-transition"
            >
              <CircleX size={17} className="text-[14px] shrink-0" aria-hidden="true" />
              <span>{phoneCheck.message}</span>
            </p>
          )}
        </div>

        <div>
          <label htmlFor={passwordId} className="block base-label mb-1">
            Mật khẩu
          </label>
          <div className="relative">
            <LockKeyhole size={17} className="text-base absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none" aria-hidden="true" />
            <input
              id={passwordId}
              type={showPassword ? "text" : "password"}
              name="login_password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={() => setPasswordTouched(true)}
              placeholder="Nhập mật khẩu"
              aria-invalid={showPasswordError}
              aria-describedby={showPasswordError ? passwordId + "-error" : undefined}
              className={`base-input !pl-10 !pr-12 text-sm ${showPasswordError ? "is-error" : ""}`}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[8px] flex items-center justify-center text-[#64748B] hover:text-[var(--dm-ink)] hover:bg-[var(--dm-soft)] ds-transition cursor-pointer"
            >
              {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </div>
          {showPasswordError && (
            <p role="alert" id={passwordId + "-error"} className="mt-1.5 text-xs font-medium text-[#991B1B]">
              Vui lòng nhập mật khẩu.
            </p>
          )}
          <div className="flex justify-end mt-2">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[var(--dm-accent)] hover:underline"
            >
              Quên mật khẩu?
            </Link>
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="base-btn base-btn-primary base-btn-md w-full"
        >
          {submitting && <LoaderCircle size={18} className="v2-spinner" aria-hidden="true" />}
          <span>{submitting ? "Đang xác thực..." : "Đăng nhập"}</span>
        </button>
      </form>

      <div className="pt-4 border-t border-[var(--dm-ink)]/10 space-y-3 text-center text-xs text-[#475569]">
        <div>
          Chưa có tài khoản?{" "}
          <Link to="/register" className="text-[var(--dm-accent)] font-semibold hover:underline">
            Đăng ký tài khoản
          </Link>
        </div>

        <Link
          to="/emergency-triage"
          className="base-btn base-btn-md w-full bg-[var(--base-semantic-danger-surface)] text-[var(--base-semantic-danger-text)] hover:underline"
        >
          <TriangleAlert size={17} className="text-sm" aria-hidden="true" />
          <span>Sàng lọc phản vệ · 115</span>
        </Link>

        {IS_MOCK_MODE && (
          <div className="pt-3 border-t border-dashed border-[var(--dm-ink)]/15 text-left space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--dm-ink)]">
                Dùng thử theo vai trò
              </span>
              <button
                type="button"
                onClick={async () => {
                  const { resetMockState } = await import("../../services/mockAdapter");
                  resetMockState();
                  toast.success("Đã khôi phục dữ liệu mẫu ban đầu");
                }}
                className="text-xs font-semibold text-[var(--dm-accent)] hover:underline cursor-pointer"
              >
                Đặt lại dữ liệu
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.phone}
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setSubmitting(true);
                    try {
                      const { mappedRole } = await authService.login(acc.phone, "Mayday@123");
                      navigate(returnPath(new URLSearchParams(window.location.search).get("from"), mappedRole), { replace: true });
                    } catch (err) {
                      toast.error(err?.message || "Đăng nhập thất bại");
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="base-btn base-btn-secondary base-btn-sm text-xs cursor-pointer"
                  title={`${acc.name} (${acc.phone})`}
                >
                  {acc.role}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
