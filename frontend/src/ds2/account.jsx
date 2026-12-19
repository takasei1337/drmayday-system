import { useState, useRef } from "react";
import { authService } from "../services";
import { evaluatePasswordRules } from "../utils/validationUtils";
import { Modal } from "./feedback";
import { Input, Button, PasswordRequirements } from "./fields";

export function ChangePasswordModal({ open, onClose }) {
  return open ? <PasswordForm onClose={onClose} /> : null;
}
function PasswordForm({ onClose }) {
  const [values, setValues] = useState(["", "", ""]);
  const [submitted, submit] = useState(false);
  const [state, update] = useState("");
  const form = useRef(null);
  const [old, next, again] = values;
  const rules = evaluatePasswordRules(next, again);
  const errors = [
    !old && "Nhập mật khẩu hiện tại.",
    !rules.isValid
      ? "Kiểm tra các yêu cầu bên dưới."
      : next === old && "Chọn mật khẩu khác mật khẩu hiện tại.",
    !rules.confirmMatches && "Mật khẩu nhập lại chưa khớp.",
  ];
  const busy = state === "busy";
  async function save(e) {
    e.preventDefault();
    if (busy) return;
    submit(true);
    const invalid = errors.findIndex(Boolean);
    if (invalid >= 0) {
      form.current.querySelectorAll("input")[invalid]?.focus();
      return;
    }
    update("busy");
    try {
      await authService.changePassword({
        old_password: old,
        new_password: next,
        confirm_password: again,
      });
      update("done");
    } catch {
      update("failed");
    }
  }
  return (
    <Modal
      open
      title="Đổi mật khẩu"
      onClose={busy ? undefined : onClose}
      size="sm"
    >
      {state === "done" ? (
        <div className="v2-stack">
          <p role="status">Đã đổi mật khẩu.</p>
          <Button onClick={onClose}>Đóng</Button>
        </div>
      ) : (
        <form ref={form} onSubmit={save} className="v2-stack" noValidate>
          {["Mật khẩu hiện tại", "Mật khẩu mới", "Nhập lại mật khẩu mới"].map(
            (label, i) => (
              <div key={label}>
                <Input
                  type="password"
                  required
                  label={label}
                  value={values[i]}
                  autoComplete={i ? "new-password" : "current-password"}
                  disabled={busy}
                  error={submitted ? errors[i] || undefined : undefined}
                  onChange={(e) =>
                    setValues(
                      values.map((v, j) => (i === j ? e.target.value : v)),
                    )
                  }
                />
                {i === 1 && <PasswordRequirements password={next} />}
              </div>
            ),
          )}
          {state === "failed" && (
            <p role="alert">
              Chưa đổi được mật khẩu. Hãy kiểm tra lại thông tin.
            </p>
          )}
          <div className="v2-actions">
            <Button
              variant="secondary"
              type="button"
              onClick={onClose}
              disabled={busy}
            >
              Hủy
            </Button>
            <Button type="submit" loading={busy}>
              Đổi mật khẩu
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
