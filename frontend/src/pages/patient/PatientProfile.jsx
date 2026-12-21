import { useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Calendar, IdCard, MapPin, Pencil, PhoneCall, Save, ShieldCheck, UserRound } from "lucide-react";
import toast from "react-hot-toast";
import { authService, getStoredUser } from "../../services";
import { useResource } from "../../hooks/useList";
import { validateVietnamesePhone } from "../../utils/validationUtils";
import { Button, DatePicker, Input, Select } from "../../ds2/fields";
import { DetailSkeleton } from "../../ds2/feedback";
import { StatusBadge } from "../../ds2/surfaces";
import "../../ds2/Profile.css";

const genders = [{ value: "female", label: "Nữ" }, { value: "male", label: "Nam" }];
const careers = [
  { value: "Cong nhan", label: "Công nhân" },
  { value: "Nong dan", label: "Nông dân" },
  { value: "Hoc sinh - Sinh vien", label: "Học sinh, sinh viên" },
  { value: "Can bo cong chuc", label: "Cán bộ, công chức" },
  { value: "Khac", label: "Khác" },
];

function formValues(profile) {
  const stored = getStoredUser() || {};
  const gender = String(profile.gioi_tinh || profile.gender || "").trim().toLowerCase();
  const career = (profile.career || profile.nghe_nghiep || "").trim();
  return {
    full_name: profile.full_name || stored.full_name || "",
    phone: profile.phone || stored.phone || "",
    gender: ["male", "nam"].includes(gender) ? "male" : "female",
    date_of_birth: String(
      profile.date_of_birth || (profile.year_of_birth ? profile.year_of_birth + "-01-01" : ""),
    ).slice(0, 10),
    career: careers.some(option => option.value === career) ? career : "",
    ethnic: profile.ethnic || profile.dan_toc || "Kinh",
    health_insurance_number: profile.health_insurance_number || profile.bhyt_so_the || "",
    health_insurance_validate: String(profile.health_insurance_validate || profile.bhyt_gia_tri_den || "").slice(0, 10),
    city_address: profile.city_address || profile.dia_chi_tinh_tp || "",
    detail_address:
      profile.detail_address ??
      ([
        profile.hamlet_address || profile.dia_chi_so_nha_thon_pho,
        profile.commune_address || profile.dia_chi_xa_phuong,
      ]
        .map((v) => String(v || "").trim())
        .filter(Boolean)
        .join(", ")),
    next_of_kin_name: profile.next_of_kin_name || "",
    next_of_kin_phone: profile.next_of_kin_phone || "",
  };
}

function payload(values) {
  return {
    full_name: values.full_name.trim(),
    gender: values.gender,
    ethnic: values.ethnic.trim() || "Kinh",
    city_address: values.city_address.trim() || null,
    commune_address: null,
    hamlet_address: values.detail_address.trim() || null,
    next_of_kin_name: values.next_of_kin_name.trim() || null,
    next_of_kin_phone: values.next_of_kin_phone.includes("*")
      ? undefined
      : values.next_of_kin_phone.replace(/\s+/g, "") || undefined,
    date_of_birth: values.date_of_birth && !values.date_of_birth.includes("*") ? values.date_of_birth : undefined,
    career: values.career || undefined,
    health_insurance_number: values.health_insurance_number.includes("*")
      ? undefined
      : values.health_insurance_number.trim().toUpperCase() || undefined,
    health_insurance_validate: values.health_insurance_validate || undefined,
  };
}

function Group({ icon: Icon, title, children, badge, stacked }) {
  return (
    <section className="v2-profile-group" data-stacked={stacked}>
      <header><Icon size={20} aria-hidden="true" /><h2>{title}</h2>{badge}</header>
      <div>{children}</div>
    </section>
  );
}

function ProfileForm({ initial }) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState("");
  const changed = Object.keys(values).some(key => values[key] !== saved[key]);
  const kinPhoneMasked = values.next_of_kin_phone.includes("*");
  const phoneCheck = validateVietnamesePhone(values.next_of_kin_phone);
  const nameError = !values.full_name.trim() && "Nhập họ và tên.";
  const phoneError = !kinPhoneMasked && values.next_of_kin_phone.trim() && !phoneCheck.isValid && phoneCheck.message;
  const insured = Boolean(saved.health_insurance_number.trim());

  function bind(name) {
    return {
      name,
      value: values[name],
      onChange(event) {
        const value = event.target.value;
        setValues(previous => ({ ...previous, [name]: value }));
        setFailure("");
      },
    };
  }

  async function save(event) {
    event.preventDefault();
    if (saving || !changed) return;
    setSubmitted(true);
    if (nameError || phoneError) {
      event.currentTarget.elements.namedItem(nameError ? "full_name" : "next_of_kin_phone")?.focus();
      return;
    }
    setSaving(true);
    setFailure("");
    try {
      const update = payload(values);
      const { data } = await authService.updateProfile(update, { silent: true });
      const result = formValues({ ...values, ...update, ...data });
      setSaved(result);
      setValues(result);
      setSubmitted(false);
      toast.success("Đã lưu thông tin cá nhân.");
    } catch (error) {
      setFailure(error.message || "Chưa lưu được thay đổi. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="v2-profile" noValidate>
      <h1>Thông tin cá nhân</h1>
      <fieldset disabled={saving} className="v2-profile-body" aria-label="Thông tin cá nhân">
        <Group icon={UserRound} title="Nhân thân">
          <Input label="Họ và tên" {...bind("full_name")} autoComplete="name" required error={submitted && nameError} />
          <Input label="Số điện thoại đăng nhập" value={values.phone} type="tel" readOnly leadingIcon="lock" />
          {values.date_of_birth.includes("*") ? (
            <Input
              label="Ngày sinh"
              value={values.date_of_birth}
              readOnly
              leadingIcon={Calendar}
              trailingIcon={Pencil}
              trailingIconLabel="Đổi ngày sinh"
              onTrailingIconClick={() => setValues((prev) => ({ ...prev, date_of_birth: "" }))}
            />
          ) : (
            <DatePicker label="Ngày sinh" {...bind("date_of_birth")} autoComplete="bday" />
          )}
          <Select label="Giới tính" {...bind("gender")} options={genders} />
          <Select label="Nghề nghiệp" {...bind("career")} options={careers} placeholder="Chọn nghề nghiệp" />
          <Input label="Dân tộc" {...bind("ethnic")} />
        </Group>
        <Group icon={MapPin} title="Địa chỉ cư trú" stacked>
          <Input label="Tỉnh, thành phố" {...bind("city_address")} autoComplete="address-level1" />
          <Input label="Địa chỉ cụ thể" {...bind("detail_address")} autoComplete="street-address" wrapperClassName="v2-profile-wide" />
        </Group>
        <Group icon={ShieldCheck} title="Bảo hiểm y tế"
          badge={<StatusBadge variant={insured ? "active" : "neutral"} label={insured ? "Đã khai báo" : "Chưa khai báo"} dot />}>
          <Input label="Số thẻ BHYT" {...bind("health_insurance_number")} leadingIcon={IdCard} autoCapitalize="characters" />
          <DatePicker label="Có giá trị đến" {...bind("health_insurance_validate")} />
        </Group>
        <Group icon={PhoneCall} title="Liên hệ khẩn cấp">
          <Input label="Họ và tên người thân" {...bind("next_of_kin_name")} autoComplete="section-kin name" />
          <Input label="Số điện thoại người thân" {...bind("next_of_kin_phone")} type="tel" autoComplete="section-kin tel"
            error={(submitted || phoneCheck.state === "invalid") && phoneError} />
        </Group>
      </fieldset>
      {failure && <p role="alert">{failure}</p>}
      <footer>
        {changed && <Button variant="secondary" disabled={saving} onClick={() => {
          setValues(saved);
          setFailure("");
          setSubmitted(false);
        }}>Hủy thay đổi</Button>}
        <Button type="submit" leadingIcon={Save} loading={saving} disabled={!changed}>
          {saving ? "Đang lưu…" : "Lưu thay đổi"}
        </Button>
      </footer>
    </form>
  );
}

export default function Profile() {
  const [params] = useSearchParams();
  const recordId = params.get("recordId");
  const state = useResource(async signal => {
    const { data } = await authService.getProfile({ silent: true, signal });
    return formValues(data || {});
  }, []);
  if (recordId) return <Navigate replace to={"/patient/records/" + recordId + "?from=/patient/profile"} />;
  if (state.loading) return <DetailSkeleton />;
  if (state.error) return <div role="alert">Không tải được thông tin cá nhân. <Button onClick={state.retry}>Thử lại</Button></div>;
  return <ProfileForm initial={state.data} />;
}
