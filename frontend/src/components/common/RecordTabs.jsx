import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ClipboardList, History, Images, Pill, FlaskConical } from "lucide-react";
import { Avatar, ConfirmDialog, StatusBadge, getClinicalTypeMeta, getMedicalRecordStatusMeta } from "../ui";
import { returnPath, withSource } from "../../utils/navigation";
import "./Records.css";
import "../../ds2/RecordOverview.css";

const tabs = [
  ["overview", "Tổng quan", ClipboardList],
  ["prescriptions", "Khám và đơn thuốc", Pill],
  ["lab-requests", "Xét nghiệm", FlaskConical],
  ["lesions", "Ảnh", Images],
  ["history", "Lịch sử", History],
];

export default function RecordTabs({ record, children, dirty = false }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [pendingPath, setPendingPath] = useState(null);
  const active = useLocation().pathname.split("/")[2];
  const id = params.get("recordId");
  if (!id || String(record?.medical_record_id) !== id) return null;
  const from = returnPath(params.get("from"), "doctor");
  const status = getMedicalRecordStatusMeta(record.status, { doctor: true });
  const type = getClinicalTypeMeta(record.clinical_type || record.loai_benh_an);
  return (
    <header className="mr-header">
      <div className="mr-identity">
        <span aria-hidden="true"><Avatar name={record.patient_name} size="lg" /></span>
        <div>
          <div className="mr-title">
            <h1>{record.patient_name}</h1>
            <span>{record.record_code || `HS-${id}`}</span>
            <StatusBadge variant={status.variant} label={status.label} dot />
          </div>
          <div className="mr-meta">
            <span className="mr-meta-item">
              <small>Thể bệnh</small>
              <strong>{type.shortLabel}</strong>
            </span>
            <span className="mr-meta-item">
              <small>Số điện thoại</small>
              <strong>{record.phone || "Chưa cập nhật"}</strong>
            </span>
          </div>
        </div>
        {children}
      </div>
      <nav aria-label="Nội dung bệnh án">
        {tabs.map(([value, label, Icon]) => {
          const target = withSource("/doctor/" + value + "?recordId=" + encodeURIComponent(id), from);
          return (
            <Link key={value} aria-current={active === value ? "page" : undefined}
              onClick={event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                if (value === active) {
                  event.preventDefault();
                  return;
                }
                if (dirty) {
                  event.preventDefault();
                  setPendingPath(target);
                }
              }}
              to={target}>
              <Icon size={17} aria-hidden="true" />{label}
            </Link>
          );
        })}
      </nav>
      <ConfirmDialog
        open={Boolean(pendingPath)}
        onClose={() => setPendingPath(null)}
        onConfirm={() => {
          const next = pendingPath;
          setPendingPath(null);
          if (next) navigate(next);
        }}
        variant="destructive"
        title="Rời mục đang chỉnh sửa?"
        message="Các thay đổi chưa lưu sẽ bị bỏ qua nếu bạn chuyển sang mục khác."
        confirmLabel="Chuyển mục"
        cancelLabel="Ở lại"
      />
    </header>
  );
}
