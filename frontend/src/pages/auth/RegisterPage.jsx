import { CircleX, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useState, useId } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { authService } from "../../services";
import Select from "../../components/ui/Select";
import PasswordRequirements from "../../components/ui/PasswordRequirements";
import { evaluatePasswordRules, validateVietnamesePhone } from "../../utils/validationUtils";

const CAREER_OPTIONS = [
  { value: "", label: "-- Chọn nghề nghiệp --" },
  { value: "Cong nhan", label: "Công nhân" },
  { value: "Nong dan", label: "Nông dân" },
  { value: "Hoc sinh - Sinh vien", label: "Học sinh - Sinh viên" },
  { value: "Can bo cong chuc", label: "Cán bộ công chức" },
  { value: "Khac", label: "Khác" },
];

const GENDER_OPTIONS = [
  { value: "female", label: "Nữ" },
  { value: "male", label: "Nam" },
];

export default function RegisterPage() {
  const navigate = useNavigate();

  const fullNameId = useId();
  const phoneId = useId();
  const yobId = useId();
  const genderId = useId();
  const careerId = useId();
  const bhytId = useId();
  const cityId = useId();
  const communeId = useId();
  const hamletId = useId();
  const pwdId = useId();
  const confirmId = useId();

  // Form State (strictly aligned with DB tables public.nguoi & public.benhnhan, zero ma_his exposed to patient)
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [yearOfBirth, setYearOfBirth] = useState("");
  const [gender, setGender] = useState("female");
  const [career, setCareer] = useState("");
  const [bhyt, setBhyt] = useState("");
  const [cityAddress, setCityAddress] = useState("");
  const [communeAddress, setCommuneAddress] = useState("");
  const [hamletAddress, setHamletAddress] = useState("");

  // Passwords
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Terms & Submission
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [yearTouched, setYearTouched] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const phoneCheck = validateVietnamesePhone(phone);
  const pwdEval = evaluatePasswordRules(password, confirmPassword);
  const yobNum = Number(yearOfBirth);
  const yobValid =
    !yearOfBirth || (Number.isInteger(yobNum) && yobNum >= 1900 && yobNum <= new Date().getFullYear());
  const showPhoneError =
    (phoneTouched || submitted) &&
    !phoneCheck.isValid;

  const mismatch = (confirmTouched || submitted) && pwdEval.confirmChecked && !pwdEval.confirmMatches;
  const yearError = (yearTouched || submitted) && !yobValid;
  const isFormReady = Boolean(
    fullName.trim() &&
      phoneCheck.isValid &&
      yearOfBirth &&
      yobValid &&
      pwdEval.isValid &&
      pwdEval.confirmMatches &&
      agreeTerms
  );
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;
    setSubmitted(true);
    const cleanPhone = phoneCheck.normalized;

    if (!fullName.trim()) {
      document.getElementById(fullNameId)?.focus();
      toast.error("Vui lòng điền Họ và tên bệnh nhân!");
      return;
    }
    if (!phoneCheck.isValid) {
      document.getElementById(phoneId)?.focus();
      return;
    }
    if (!yearOfBirth || !yobValid) {
      document.getElementById(yobId)?.focus();
      return;
    }
    if (!pwdEval.isValid) {
      document.getElementById(pwdId)?.focus();
      toast.error("Mật khẩu chưa đạt đủ điều kiện bảo mật bắt buộc!");
      return;
    }
    if (!pwdEval.confirmMatches) {
      document.getElementById(confirmId)?.focus();
      return;
    }
    if (!agreeTerms) {
      toast.error("Vui lòng xác nhận đồng ý các điều khoản bảo mật dữ liệu y tế!");
      return;
    }

    setIsLoading(true);
    try {
      await authService.signup({
        full_name: fullName.trim(),
        phone: cleanPhone,
        password,
        year_of_birth: Number(yearOfBirth),
        gender,
        career: career || undefined,
        health_insurance_number: bhyt.trim() || undefined,
        city_address: cityAddress.trim() || undefined,
        dia_chi_tinh_tp: cityAddress.trim() || undefined,
        dia_chi_xa_phuong: communeAddress.trim() || undefined,
        dia_chi_so_nha_thon_pho: hamletAddress.trim() || undefined,
      });
      toast.success("Đăng ký hồ sơ bệnh nhân thành công! Vui lòng đăng nhập.");
      navigate("/login");
    } catch {
      // Error toast displayed by apiClient
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="ds-card ds-group p-[var(--ds-card-padding)] mb-6">


      <div>
        <h1 className="base-heading-h1 text-[var(--hospital-navy)] text-center">
          Đăng ký hồ sơ khám
        </h1>
      </div>

      <form onSubmit={handleSubmit} className="ds-form">
        {/* Section 1: Demographics */}
        <div className="space-y-4 pt-2 border-t border-[var(--dm-ink)]/10">
          <h2 className="text-sm font-semibold text-[var(--dm-ink)]">
            Thông tin cá nhân
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Full Name */}
            <div>
              <label htmlFor={fullNameId} className="block base-label mb-1">
                Họ và tên bệnh nhân <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id={fullNameId} autoComplete="name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ví dụ: Nguyễn Thị Mai"
                className="base-input text-sm"
                required
              />
            </div>

            {/* Phone */}
            <div>
              <label htmlFor={phoneId} className="block base-label mb-1">
                Số điện thoại di động <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id={phoneId}
                type="tel"
                inputMode="numeric"
                name="reg_phone"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                onBlur={() => setPhoneTouched(true)}
                placeholder="Ví dụ: 0988776655"
                aria-invalid={showPhoneError}
                aria-describedby={showPhoneError ? phoneId + "-error" : undefined}
                className={`base-input text-sm base-mono ${
                  showPhoneError ? "is-error" : ""
                }`}
                required
              />
              {showPhoneError && (
                <p
                  role="alert" id={phoneId + "-error"}
                  className="mt-1 text-[12px] font-medium flex items-center gap-1.5 text-[#DC2626] ds-transition"
                >
                  <CircleX size={17} className="text-[13px] shrink-0" aria-hidden="true" />
                  <span>{phoneCheck.message}</span>
                </p>
              )}
            </div>

            {/* Year of birth */}
            <div>
              <label htmlFor={yobId} className="block base-label mb-1">
                Năm sinh <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id={yobId}
                onBlur={() => setYearTouched(true)}
                aria-invalid={yearError}
                aria-describedby={yearError ? yobId + "-error" : undefined}
                autoComplete="bday-year"
                type="number"
                inputMode="numeric"
                value={yearOfBirth}
                onChange={(e) => setYearOfBirth(e.target.value)}
                min="1900"
                max={new Date().getFullYear()}
                placeholder="1995"
                className={`base-input text-sm base-mono ${yearError ? "is-error" : ""}`}
                required
              />
              {yearError && <p role="alert" id={yobId + "-error"} className="mt-1 text-xs text-[#B91C1C]">Nhập năm từ 1900 đến {new Date().getFullYear()}.</p>}
            </div>

            {/* Gender (strictly Nam / Nữ matching public.nguoi.gioi_tinh) */}
            <div>
              <Select
                id={genderId}
                label="Giới tính"
                required
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                options={GENDER_OPTIONS}
              />
            </div>

            {/* Career (strictly 5 DB enum options + placeholder) */}
            <div>
              <Select
                id={careerId}
                label="Nghề nghiệp"
                value={career}
                onChange={(e) => setCareer(e.target.value)}
                options={CAREER_OPTIONS}
                placeholder="-- Chọn nghề nghiệp --"
              />
            </div>

            {/* Insurance Number */}
            <div>
              <label htmlFor={bhytId} className="block base-label mb-1">
                Số thẻ Bảo hiểm Y tế (BHYT)
              </label>
              <input
                id={bhytId}
                type="text"
                name="reg_bhyt"
                autoComplete="off"
                value={bhyt}
                onChange={(e) => setBhyt(e.target.value)}
                placeholder="Ví dụ: DN4010120894567"
                className="base-input text-sm base-mono uppercase placeholder:normal-case"
              />
            </div>

            {/* 3-Column Address matching public.nguoi */}
            <div>
              <label htmlFor={cityId} className="block base-label mb-1">
                Tỉnh / Thành phố
              </label>
              <input
                id={cityId} autoComplete="address-level1"
                type="text"
                value={cityAddress}
                onChange={(e) => setCityAddress(e.target.value)}
                placeholder="Ví dụ: Hà Nội"
                className="base-input text-sm"
              />
            </div>

            <div>
              <label htmlFor={communeId} className="block base-label mb-1">
                Quận / Huyện / Xã / Phường
              </label>
              <input
                id={communeId} autoComplete="address-level2"
                type="text"
                value={communeAddress}
                onChange={(e) => setCommuneAddress(e.target.value)}
                placeholder="Ví dụ: Phường Phương Mai"
                className="base-input text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor={hamletId} className="block base-label mb-1">
                Số nhà / Thôn / Phố
              </label>
              <input
                id={hamletId}
                type="text"
                value={hamletAddress}
                onChange={(e) => setHamletAddress(e.target.value)}
                placeholder="Ví dụ: Số 15A Phương Mai"
                className="base-input text-sm"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Security & Credentials */}
        <div className="space-y-4 pt-3 border-t border-[var(--dm-ink)]/10">
          <h2 className="text-sm font-semibold text-[var(--dm-ink)]">
            Tạo mật khẩu
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor={pwdId} className="block base-label mb-1">
                Mật khẩu <span className="text-[#DC2626]">*</span>
              </label>
              <div className="relative">
                <input
                  id={pwdId} aria-describedby={pwdId + "-rules"} aria-invalid={submitted && !pwdEval.isValid}
                  type={showPassword ? "text" : "password"}
                  name="reg_password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Tối thiểu 8 ký tự..."
                  className="base-input !pr-11 text-sm"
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
            </div>

            <div>
              <label htmlFor={confirmId} className="block base-label mb-1">
                Xác nhận lại mật khẩu <span className="text-[#DC2626]">*</span>
              </label>
              <div className="relative">
                <input
                  id={confirmId}
                  onBlur={() => setConfirmTouched(true)}
                  aria-invalid={mismatch}
                  aria-describedby={mismatch ? confirmId + "-error" : undefined}
                  type={showConfirmPassword ? "text" : "password"}
                  name="reg_confirm_password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu"
                  className={`base-input !pr-11 text-sm ${
                    mismatch ? "is-error" : ""
                  }`}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? "Ẩn mật khẩu xác nhận" : "Hiện mật khẩu xác nhận"}
                  aria-pressed={showConfirmPassword}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-[8px] flex items-center justify-center text-[#64748B] hover:text-[var(--dm-ink)] hover:bg-[var(--dm-soft)] ds-transition cursor-pointer"
                >
                  {showConfirmPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                </button>
              </div>
            </div>
          </div>

          {mismatch && <p role="alert" id={confirmId + "-error"} className="mt-1 text-xs text-[#B91C1C]">Mật khẩu xác nhận chưa trùng khớp.</p>}
          <PasswordRequirements id={pwdId + "-rules"} password={password} />

          {/* Agreement Checkbox */}
          <label className="flex items-start gap-3 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={agreeTerms}
              onChange={(e) => setAgreeTerms(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-[var(--dm-ink)]/30 text-[var(--dm-ink)] focus:ring-[#3967B5] cursor-pointer"
              required
            />
            <span className="text-xs text-[#334155] leading-relaxed">
              Tôi xác nhận các thông tin khai báo trên là trung thực và đồng ý để Bệnh viện Da liễu Trung ương quản lý hồ sơ bệnh án theo tiêu chuẩn bảo vệ dữ liệu cá nhân y tế.
            </span>
          </label>
        </div>

        {/* Submit Button */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={isLoading}
            className={`base-btn w-full h-12 text-sm font-semibold justify-center ds-transition ${
              isFormReady
                ? "bg-[#c81e3a] hover:bg-[#a61730] text-white border-transparent cursor-pointer"
                : "bg-slate-300 text-slate-600 border-slate-300 cursor-not-allowed"
            }`}
          >
            {isLoading && <LoaderCircle size={18} className="v2-spinner" aria-hidden="true" />}
            <span>{isLoading ? "Đang khởi tạo hồ sơ..." : "Đăng ký hồ sơ khám"}</span>
          </button>
        </div>
      </form>

      {/* Footer */}
      <div className="pt-4 border-t border-[var(--dm-ink)]/10 text-center text-xs text-[#475569]">
        Đã có tài khoản hồ sơ y tế?{" "}
        <Link to="/login" className="text-[var(--dm-accent)] font-semibold hover:underline">
          Đăng nhập ngay
        </Link>
      </div>
    </div>
  );
}
