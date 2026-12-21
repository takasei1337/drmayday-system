import { useState } from "react";
import { UserRoundPlus } from "lucide-react";
import toast from "react-hot-toast";
import { adminService } from "../../services";
import {
  Button,
  Input,
  Select,
  Modal,
  PasswordRequirements,
} from "../../components/ui";
import {
  evaluatePasswordRules,
  validateVietnamesePhone,
} from "../../utils/validationUtils";

export default function CreatePatient({ onCreated }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  function close() {
    if (!busy) {
      setOpen(false);
      setPassword("");
      setError("");
    }
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const phone = data.phone.replace(/\s/g, "");
    if (!data.full_name.trim()) return setError("Nhập họ và tên bệnh nhân.");
    if (!validateVietnamesePhone(phone).isValid)
      return setError("Số điện thoại không hợp lệ.");
    if (!evaluatePasswordRules(password).isValid)
      return setError("Mật khẩu chưa đáp ứng đủ yêu cầu.");
    setBusy(true);
    setError("");
    try {
      await adminService.createPatient(
        {
          full_name: data.full_name.trim(),
          phone,
          password,
          year_of_birth: Number(data.year_of_birth),
          gender: data.gender,
        },
        { silent: true },
      );
      setPassword("");
      setOpen(false);
      onCreated();
      toast.success("Đã tạo tài khoản bệnh nhân.");
    } catch (e) {
      setError(e.message || "Không tạo được bệnh nhân. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <UserRoundPlus size={17} />
        Tạo bệnh nhân
      </Button>
      <Modal
        open={open}
        title="Tạo bệnh nhân"
        size="lg"
        onClose={close}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={close}>
              Hủy
            </Button>
            <Button type="submit" form="admin-new-patient" loading={busy}>
              Tạo tài khoản
            </Button>
          </>
        }
      >
        {open && (
          <form
            id="admin-new-patient"
            className="grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-5 items-start"
            onSubmit={submit}
          >
            <div className="ds-form">
              <Input
                name="full_name"
                label="Họ và tên"
                required
                autoComplete="off"
              />
              <Input
                name="phone"
                label="Số điện thoại"
                type="tel"
                required
                autoComplete="off"
              />
              <div className="ds-form-grid">
                <Input
                  name="year_of_birth"
                  type="number"
                  min={1900}
                  max={new Date().getFullYear()}
                  label="Năm sinh"
                  required
                />
                <Select
                  name="gender"
                  label="Giới tính"
                  placeholder="Chọn giới tính"
                  required
                  options={[
                    { value: "male", label: "Nam" },
                    { value: "female", label: "Nữ" },
                  ]}
                />
              </div>
              <Input
                type="password"
                autoComplete="new-password"
                label="Mật khẩu khởi tạo"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {error && (
                <p role="alert" className="v2-field-error">
                  {error}
                </p>
              )}
            </div>
            <div className="md:sticky md:top-0">
              <PasswordRequirements password={password} />
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
