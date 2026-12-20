import { ArrowLeft, CircleX, Eye, EyeOff, LoaderCircle, Phone } from "lucide-react";
import { useState, useId } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { authService } from "../../services";
import PasswordRequirements from "../../components/ui/PasswordRequirements";
import { evaluatePasswordRules, validateVietnamesePhone } from "../../utils/validationUtils";

export default function ForgotPasswordPage() {
  const phoneId = useId();
  const otpId = useId();
  const newPwdId = useId();

  const [phone, setPhone] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [step1Submitted, setStep1Submitted] = useState(false);
  const [step, setStep] = useState(1);
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const phoneCheck = validateVietnamesePhone(phone);
  const pwdEval = evaluatePasswordRules(newPassword);
  const showPhoneError =
    (phoneTouched || step1Submitted) &&
    !phoneCheck.isValid;

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setStep1Submitted(true);
    const cleanPhone = phoneCheck.normalized;
    if (!phoneCheck.isValid) {
      document.getElementById(phoneId)?.focus();
      return;
    }
    setSubmitting(true);
    try {
      const res = await authService.forgotPassword(cleanPhone);
      const token = res.data?.reset_token || "";
      setDemoOtp(token);
      if (token) setOtp(token);
      toast.success("Đã tạo mã OTP.");
      setStep(2);
    } catch {
      // Handled by apiClient
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (submitting) return;
    const cleanPhone = phoneCheck.normalized;
    if (!otp.trim()) {
      document.getElementById(otpId)?.focus();
      toast.error("Vui lòng nhập mã OTP!");
      return;
    }
    if (!pwdEval.isValid) {
      document.getElementById(newPwdId)?.focus();
      toast.error("Mật khẩu mới chưa đáp ứng đủ điều kiện bảo mật!");
      return;
    }
    setSubmitting(true);
    try {
      await authService.resetPassword({
        phone: cleanPhone,
        otp: otp.trim(),
        new_password: newPassword,
      });
      toast.success("Đặt lại mật khẩu thành công! Vui lòng đăng nhập lại.");
      navigate("/login");
    } catch {
      // Handled by apiClient
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="ds-card ds-group p-[var(--ds-card-padding)]">


      <div>
        <h1 className="base-heading-h1 text-[var(--hospital-navy)] text-center">
          {step === 1 ? "Khôi phục mật khẩu" : "Đặt lại mật khẩu"}
        </h1>
        <p className="text-xs text-[#475569] mt-1">
          {step === 1
            ? "Nhập số điện thoại đã đăng ký để nhận mã OTP xác thực"
            : "Nhập mã OTP 6 số và thiết lập mật khẩu mới đạt chuẩn"}
        </p>
      </div>

      {step === 1 ? (
        <form onSubmit={handleSendOtp} className="ds-form">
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
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={() => setPhoneTouched(true)}
                placeholder="0912345678"
                aria-invalid={showPhoneError}
                aria-describedby={showPhoneError ? phoneId + "-error" : undefined}
                className={`base-input !pl-10 text-sm base-mono ${
                  showPhoneError ? "is-error" : ""
                }`}
                required
              />
            </div>
            {showPhoneError && (
              <p
                role="alert" id={phoneId + "-error"}
                className="mt-1.5 text-[12px] font-medium flex items-center gap-1.5 text-[#DC2626]"
              >
                <CircleX size={17} className="text-[14px] shrink-0" aria-hidden="true" />
                <span>{phoneCheck.message}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="base-btn base-btn-primary base-btn-md w-full"
          >
            {submitting && <LoaderCircle size={18} className="v2-spinner" aria-hidden="true" />}
            <span>{submitting ? "Đang gửi OTP..." : "Gửi mã OTP"}</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleResetPassword} className="ds-form">
          {demoOtp && (
            <div className="p-3 rounded-[12px] bg-[#E0F2FE] text-xs text-[#0369A1] flex items-center justify-between">
              <span>Mã OTP xác thực (môi trường Demo):</span>
              <strong className="base-mono text-sm font-bold tracking-widest">{demoOtp}</strong>
            </div>
          )}
          <div>
            <label htmlFor={otpId} className="block base-label mb-1">
              Mã xác thực OTP
            </label>
            <input
              id={otpId} autoFocus
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="Nhập mã OTP 6 số"
              className="base-input text-sm base-mono text-center tracking-widest"
              required
            />
          </div>

          <div>
            <label htmlFor={newPwdId} className="block base-label mb-1">
              Mật khẩu mới
            </label>
            <div className="relative">
              <input
                id={newPwdId} autoComplete="new-password" aria-describedby={newPwdId + "-rules"}
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Tối thiểu 8 ký tự, gồm hoa/thường/số"
                className="base-input !pr-11 text-sm"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
                aria-pressed={showPassword}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[8px] flex items-center justify-center text-[#64748B] hover:text-[var(--dm-ink)] hover:bg-[var(--dm-soft)] ds-transition cursor-pointer"
              >
                {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
          </div>

          <PasswordRequirements id={newPwdId + "-rules"} password={newPassword} />

          <button
            type="submit"
            disabled={submitting}
            className="base-btn base-btn-primary base-btn-md w-full"
          >
            {submitting && <LoaderCircle size={18} className="v2-spinner" aria-hidden="true" />}
            <span>{submitting ? "Đang cập nhật..." : "Xác nhận đổi mật khẩu"}</span>
          </button>
        </form>
      )}

      <div className="pt-4 border-t border-[var(--dm-ink)]/10 text-center text-xs text-[#475569]">
        <Link to="/login" className="text-[var(--dm-accent)] font-semibold hover:underline inline-flex items-center justify-center gap-1.5">
          <ArrowLeft size={17} className="text-xs" aria-hidden="true" />
          <span>Quay lại đăng nhập</span>
        </Link>
      </div>
    </div>
  );
}
