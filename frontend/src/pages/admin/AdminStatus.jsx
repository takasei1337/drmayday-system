import { StatusBadge, getMedicalRecordStatusMeta } from "../../components/ui";

export const recordLabels = {
  pending: "Chờ tiếp nhận",
  in_progress: "Đang điều trị",
  completed: "Hoàn thành",
  draft: "Nháp",
};

export function RecordStatus({ status }) {
  const meta = getMedicalRecordStatusMeta(status);
  const unknown = !Object.hasOwn(recordLabels, status) && meta.variant === "pending" && status !== "CHO_KHAM";
  return unknown
    ? <StatusBadge variant="neutral" label="Chưa rõ" />
    : <StatusBadge variant={meta.variant} label={recordLabels[status] ?? meta.label} dot />;
}

export function UnitStatus({ unit }) {
  if (unit.is_active == null) return <StatusBadge variant="neutral" label="Chưa rõ" />;
  const active = Number(unit.is_active) === 1;
  return <StatusBadge variant={active ? "active" : "inactive"} label={active ? "Hoạt động" : "Tạm dừng"} dot />;
}
