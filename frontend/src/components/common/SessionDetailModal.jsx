import { Button, Modal } from "../../ds2/index";
import "../../ds2/RecordOverview.css";

function formatSessionDateTime(value) {
  if (!value) return "Chưa cập nhật";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? String(value)
    : parsed.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
}

function formatDate(value) {
  if (!value) return "Chưa có lịch hẹn";
  const text = String(value);
  const parsed = new Date(text.length === 10 ? `${text}T00:00:00` : text);
  if (Number.isNaN(parsed.getTime())) return text;
  if (text.length > 10 && (parsed.getHours() !== 0 || parsed.getMinutes() !== 0)) {
    return parsed.toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  }
  return parsed.toLocaleDateString("vi-VN");
}

function NoteBlock({ label, value, emptyText }) {
  const hasValue = Boolean(value && String(value).trim());
  return (
    <div className="v2-session-note-group">
      <span className="v2-session-note-label">{label}</span>
      <div className={`v2-session-note-box${hasValue ? "" : " is-empty"}`}>
        {hasValue ? value : emptyText}
      </div>
    </div>
  );
}

export default function SessionDetailModal({ session, stt, onClose }) {
  const displayStt = stt ?? session?.lan_kham_thu ?? "";
  return (
    <Modal
      open={Boolean(session)}
      onClose={onClose}
      title={`Chi tiết lần khám #${displayStt}`}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Đóng
        </Button>
      }
    >
      {session && (
        <div className="v2-session-modal-body">
          <dl className="v2-session-modal-meta">
            <div>
              <dt>Lần khám</dt>
              <dd>Lần {displayStt}</dd>
            </div>
            <div>
              <dt>Ngày giờ khám</dt>
              <dd>{formatSessionDateTime(session.ngay_kham)}</dd>
            </div>
            <div>
              <dt>Bác sĩ phụ trách</dt>
              <dd>{session.ten_bac_si || "Chưa cập nhật"}</dd>
            </div>
            <div>
              <dt>Hẹn tái khám</dt>
              <dd>{formatDate(session.ngay_hen_tai_kham)}</dd>
            </div>
          </dl>

          <div className="v2-session-modal-notes">
            <NoteBlock
              label="Tóm tắt buổi khám"
              value={session.tom_tat_buoi_kham}
              emptyText="Chưa có ghi nhận."
            />
            <NoteBlock
              label="Dặn dò"
              value={session.dan_do}
              emptyText="Chưa có dặn dò."
            />
            <NoteBlock
              label="Hướng xử trí lần sau"
              value={session.huong_xu_tri_lan_sau}
              emptyText="Chưa có hướng xử trí."
            />
          </div>
        </div>
      )}
    </Modal>
  );
}
