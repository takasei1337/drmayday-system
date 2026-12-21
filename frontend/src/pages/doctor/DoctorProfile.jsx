import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import {
  Building2,
  KeyRound,
  Pencil,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from "lucide-react";
import toast from "react-hot-toast";
import { authService, getStoredUser } from "../../services";
import { useResource } from "../../hooks/useList";
import LoadState from "../../components/common/LoadState";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Input,
  DatePicker,
  Select,
  Modal,
  Tooltip,
} from "../../ds2";
import "./DoctorProfile.css";

const genderLabels = { male: "Nam", female: "Nữ" };
function personal(profile) {
  const gender = String(profile.gender || "").toLowerCase();
  const rawDob = String(profile.date_of_birth || "");
  return {
    full_name: profile.full_name || "",
    gender:
      gender === "nam"
        ? "male"
        : ["nu", "nữ"].includes(gender)
          ? "female"
          : genderLabels[gender]
            ? gender
            : "",
    date_of_birth: rawDob.includes("*") ? "" : rawDob.slice(0, 10),
  };
}

function Details({ icon: Icon, title, rows }) {
  return (
    <Card>
      <h2>
        <Icon size={20} aria-hidden />
        {title}
      </h2>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {value ? (
                <Tooltip content={String(value)}>
                  <span>{value}</span>
                </Tooltip>
              ) : (
                "Chưa cập nhật"
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function Profile({ initial, role = "doctor" }) {
  const { profileSaved, changePassword } = useOutletContext();
  const [profile, setProfile] = useState(initial);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isAdmin = role === "admin" || Number(profile.role_id) === 1;
  const info = personal(profile);
  const changes = draft
    ? Object.fromEntries(
        Object.entries(draft)
          .map(([k, v]) => [k, v.trim()])
          .filter(([k, v]) => v !== info[k]),
      )
    : {};
  const bind = (key) => ({
    value: draft?.[key] ?? "",
    onChange: (e) => setDraft({ ...draft, [key]: e.target.value }),
  });
  const today = new Date();
  const maxDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  async function save(event) {
    event.preventDefault();
    if (busy || !Object.keys(changes).length) return;
    if (!draft.full_name.trim()) return setError("Nhập họ và tên.");
    if (String(getStoredUser().user_id) !== String(profile.user_id))
      return setError("Tài khoản đã thay đổi. Hãy tải lại trang.");
    setBusy(true);
    setError("");
    try {
      const { data } = await authService.updateProfile(changes, {
        silent: true,
      });
      setProfile({ ...profile, ...changes, ...data });
      setDraft(null);
      profileSaved();
      toast.success("Đã cập nhật hồ sơ cá nhân.");
    } catch (err) {
      setError(err.message || "Không lưu được thay đổi. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="doctor-profile v2-stack">
      <h1>Thông tin cá nhân</h1>
      <Card className="doctor-identity">
        <Avatar name={info.full_name} src={profile.avatar_url} size="lg" />
        <div>
          <h2>{info.full_name || (isAdmin ? "Quản trị viên" : "Bác sĩ")}</h2>
          <div className="doctor-identity-meta">
            <Badge variant="neutral">{isAdmin ? "Quản trị" : "Bác sĩ"}</Badge>
            <span className="doctor-identity-code">
              {profile.employee_code || "Tài khoản " + profile.user_id}
            </span>
          </div>
        </div>
        <div className="doctor-account-actions">
          <Button
            variant="secondary"
            leadingIcon={KeyRound}
            onClick={changePassword}
          >
            Đổi mật khẩu
          </Button>
          <Button
            leadingIcon={Pencil}
            onClick={() => {
              setError("");
              setDraft(info);
            }}
          >
            Chỉnh sửa
          </Button>
        </div>
      </Card>
      <div className="doctor-profile-grid">
        <Details
          title="Thông tin cá nhân"
          icon={UserRound}
          rows={[
            ["Số điện thoại đăng nhập", profile.phone],
            [
              "Ngày sinh",
              info.date_of_birth
                ? info.date_of_birth.split("-").reverse().join("/")
                : profile.year_of_birth,
            ],
            ["Giới tính", genderLabels[info.gender]],
            ...(profile.email ? [["Email", profile.email]] : []),
          ]}
        />
        {isAdmin ? (
          <>
            <Details
              title="Quản trị"
              icon={ShieldCheck}
              rows={[
                ["Mã quản trị", profile.employee_code],
                ["Vai trò", "Quản trị hệ thống"],
                ...(profile.specialty ? [["Phụ trách", profile.specialty]] : []),
                ...(profile.job_title ? [["Chức danh", profile.job_title]] : []),
              ]}
            />
            <Details
              title="Đơn vị công tác"
              icon={Building2}
              rows={[
                ["Cơ sở", profile.branch_name || profile.work_place],
                ["Khoa", profile.department_name || "Toàn hệ thống"],
                ...(profile.room_name ? [["Phòng khám", profile.room_name]] : []),
              ]}
            />
          </>
        ) : (
          <>
            <Details
              title="Chuyên môn"
              icon={Stethoscope}
              rows={[
                ["Mã bác sĩ", profile.employee_code],
                ["Chuyên khoa", profile.specialty],
                ...(profile.job_title ? [["Chức danh", profile.job_title]] : []),
                ...(profile.license_number
                  ? [["Chứng chỉ hành nghề", profile.license_number]]
                  : []),
              ]}
            />
            <Details
              title="Phân công"
              icon={Building2}
              rows={[
                ["Cơ sở", profile.branch_name || profile.work_place],
                ["Khoa", profile.department_name],
                ["Phòng khám", profile.room_name],
              ]}
            />
          </>
        )}
      </div>
      <Modal
        open={!!draft}
        title="Chỉnh sửa thông tin cá nhân"
        onClose={() => {
          if (!busy) setDraft(null);
        }}
      >
        {draft && (
          <form className="v2-stack" onSubmit={save}>
            <Input
              label="Họ và tên"
              required
              maxLength={100}
              {...bind("full_name")}
            />
            <DatePicker
              label="Ngày sinh"
              max={maxDate}
              required={!!info.date_of_birth}
              placeholder={String(profile.date_of_birth || "").includes("*") ? profile.date_of_birth : undefined}
              {...bind("date_of_birth")}
            />
            <Select
              label="Giới tính"
              placeholder="Chọn giới tính"
              required={!!info.gender}
              options={Object.entries(genderLabels).map(([value, label]) => ({
                value,
                label,
              }))}
              {...bind("gender")}
            />
            {error && <p role="alert">{error}</p>}
            <div className="doctor-account-actions">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => setDraft(null)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                loading={busy}
                disabled={!Object.keys(changes).length}
              >
                Lưu thay đổi
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export default function DoctorProfile({ role = "doctor" }) {
  const account = getStoredUser();
  const state = useResource(
    async (signal) => {
      const { data } = await authService.getProfile({ signal, silent: true });
      if (!data?.user_id || String(data.user_id) !== String(account.user_id))
        throw new Error("Tài khoản không khớp");
      return { ...account, ...data };
    },
    [account.user_id],
  );
  return (
    <LoadState {...state}>
      {state.data && <Profile key={account.user_id} initial={state.data} role={role} />}
    </LoadState>
  );
}
