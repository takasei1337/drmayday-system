import "./AdminDirectory.css";
import { Eye, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { adminService, medicalRecordService, patientTrackingService } from "../../services";
import { useResource } from "../../hooks/useList";
import { RecordStatus } from "./AdminStatus";
import { withSource } from "../../utils/navigation";
import {
  Button,
  ConfirmDialog,
  StatusBadge,
  Tooltip,
  TruncatedText,
  getClinicalTypeMeta,
} from "../../components/ui";
import LoadState from "../../components/common/LoadState";
import SessionDetailModal from "../../components/common/SessionDetailModal";

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString("vi-VN");
}

function formatSessionDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
}

function shortDate(value) {
  if (!value) return "—";
  const text = String(value);
  const d = new Date(text.length === 10 ? `${text}T00:00:00` : text);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("vi-VN");
}

export default function AdminRecordDetail() {
  const { recordId } = useParams();
  return <AdminRecordDetailPanel key={recordId} />;
}

function AdminRecordDetailPanel() {
  const { recordId } = useParams();
  const navigate = useNavigate();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedSession, setSelectedSession] = useState(null);

  const bundleState = useResource(
    async (signal) => {
      const bundle = await medicalRecordService.getFullRecordBundle(recordId, { signal, silent: true });
      const pid = bundle?.patient_id;
      let assignedDoctorName = bundle?.assigned_doctor_name || null;
      if (!assignedDoctorName && bundle?.assigned_doctor_id) {
        const doc = await adminService
          .getUserById(bundle.assigned_doctor_id, { signal, silent: true })
          .catch(() => null);
        assignedDoctorName = doc?.full_name || null;
      }
      let uas7 = [];
      let uct = [];
      if (pid) {
        [uas7, uct] = await Promise.all([
          patientTrackingService
            .getUas7PatientScores(pid, { params: { medical_record_id: recordId }, signal, silent: true })
            .catch(() => null),
          patientTrackingService
            .getUctSurveys({ patient_id: pid, medical_record_id: recordId }, { signal, silent: true })
            .catch(() => null),
        ]);
      }
      return {
        ...bundle,
        assigned_doctor_name: assignedDoctorName,
        trackingError: uas7 === null || uct === null,
        uas7: uas7 === null ? null : (Array.isArray(uas7) ? uas7 : []).filter(
          (x) => Number(x.medical_record_id) === Number(recordId)
        ),
        uct: uct === null ? null : (Array.isArray(uct) ? uct : []).filter(
          (x) => Number(x.medical_record_id) === Number(recordId)
        ),
      };
    },
    [recordId]
  );

  const record = bundleState.data;
  const handleDelete = async () => {
    if (!record || deleting) return;
    setDeleting(true);
    try {
      await medicalRecordService.deleteRecord(recordId);
      toast.success(`Đã xóa bệnh án HS-${recordId}`);
      navigate("/admin/records", { replace: true });
    } catch (err) {
      toast.error(err?.message || "Không xóa được bệnh án.");
    } finally {
      setDeleting(false);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="admin-directory base-page-stack">
      <LoadState {...bundleState}>
        {record && (
          <div className="base-page-stack">
            <section className="ds-card p-[var(--space-card-pad)] flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="base-mono text-sm font-bold text-[var(--hospital-blue)]">
                      HS-{record.medical_record_id}
                    </span>
                    <RecordStatus status={record.status} />
                    <StatusBadge {...getClinicalTypeMeta(record.clinical_type)} />
                  </div>
                  <h1 className="base-heading-h2 text-[var(--hospital-navy)]">
                    {record.patient_name || `BN-${record.patient_id}`}
                  </h1>
                </div>
                <button type="button" onClick={() => setConfirmOpen(true)}
                  className="base-btn base-btn-secondary base-btn-md !text-[var(--base-semantic-danger-text)]">
                  <Trash2 size={18} aria-hidden /> Xóa bệnh án
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-[var(--base-border-opaque)] text-sm">
                <div>
                  <span className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
                    Hồ sơ người bệnh
                  </span>
                  {record.patient_id ? (
                    <Link
                      to={withSource(`/admin/users/${record.patient_id}`)}
                      className="font-semibold text-[var(--hospital-navy)] hover:underline"
                    >
                      BN-{record.patient_id}
                    </Link>
                  ) : (
                    <span>—</span>
                  )}
                </div>
                <div>
                  <span className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
                    Bác sĩ phụ trách
                  </span>
                  {record.assigned_doctor_id ? (
                    <Tooltip content={record.assigned_doctor_name || `BS-${record.assigned_doctor_id}`}>
                      <Link
                        to={withSource(`/admin/users/${record.assigned_doctor_id}`)}
                        className="font-semibold text-[var(--hospital-navy)] hover:underline"
                      >
                        {record.assigned_doctor_name || `BS-${record.assigned_doctor_id}`}
                      </Link>
                    </Tooltip>
                  ) : (
                    <span>Chưa phân công</span>
                  )}
                </div>
                <div>
                  <span className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
                    Phòng khám
                  </span>
                  {record.room_name ? (
                    <Tooltip content={record.room_name}>
                      <span className="font-medium text-[var(--color-text-primary)]">
                        {record.room_name}
                      </span>
                    </Tooltip>
                  ) : (
                    <span className="font-medium text-[var(--color-text-primary)]">
                      Chưa phân phòng
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
                    Ngày khởi tạo
                  </span>
                  {record.created_at ? (
                    <Tooltip content={formatDateTime(record.created_at)}>
                      <span className="base-mono text-[var(--color-text-primary)]">
                        {formatDateTime(record.created_at)}
                      </span>
                    </Tooltip>
                  ) : (
                    <span className="base-mono text-[var(--color-text-primary)]">—</span>
                  )}
                </div>
              </div>

              {record.diagnosis && (
                <div className="p-4 rounded-[var(--radius-card)] bg-[var(--surface-inset)]">
                  <span className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
                    Chẩn đoán &amp; hướng dẫn điều trị
                  </span>
                  <p className="text-sm text-[var(--color-text-primary)]">{record.diagnosis}</p>
                </div>
              )}
            </section>

            <div className="grid grid-cols-1 gap-[var(--space-card-gap)]">
              <section className="ds-card p-[var(--space-card-pad)] flex flex-col gap-4">
                <h2 className="base-heading-h4 text-[var(--hospital-navy)]">
                  Các lần khám ({record.sessions?.length || 0})
                </h2>
                {!record.sessions?.length ? (
                  <p className="text-sm text-[var(--color-text-muted)]">Chưa có phiên khám nào được ghi nhận.</p>
                ) : (
                  <div className="overflow-x-auto base-table-container">
                    <table className="base-table w-full min-w-[640px]" aria-label="Các lần khám">
                      <thead>
                        <tr>
                          <th className="whitespace-nowrap">STT</th>
                          <th className="whitespace-nowrap">Ngày giờ khám</th>
                          <th className="whitespace-nowrap">Bác sĩ</th>
                          <th className="whitespace-nowrap">Hẹn tái khám</th>
                          <th className="text-right whitespace-nowrap sticky-action-col">
                            <span className="sr-only">Thao tác</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {record.sessions.map((s, idx) => {
                          const stt = s.lan_kham_thu ?? idx + 1;
                          return (
                            <tr key={s.ma_phien_kham || idx}>
                              <td className="base-mono font-semibold text-[var(--hospital-navy)] whitespace-nowrap">
                                {stt}
                              </td>
                              <td className="base-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                                {s.ngay_kham ? (
                                  <Tooltip content={formatDateTime(s.ngay_kham)}>
                                    <span>{formatSessionDateTime(s.ngay_kham)}</span>
                                  </Tooltip>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className="whitespace-nowrap">
                                <TruncatedText text={s.ten_bac_si || "—"} maxWidthClass="max-w-[200px]" />
                              </td>
                              <td className="base-mono text-[var(--color-text-secondary)] whitespace-nowrap">
                                {shortDate(s.ngay_hen_tai_kham)}
                              </td>
                              <td className="text-right whitespace-nowrap sticky-action-col">
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  iconOnly
                                  title="Xem chi tiết"
                                  leadingIcon={<Eye size={15} />}
                                  onClick={() => setSelectedSession({ session: s, stt })}
                                >
                                  Xem chi tiết
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section className="ds-card p-[var(--space-card-pad)] flex flex-col gap-4">
                <h2 className="base-heading-h4 text-[var(--hospital-navy)]">
                  Nhật ký UAS7 và khảo sát UCT
                </h2>
                {record.trackingError && (
                  <div role="alert" className="text-sm">
                    Chưa tải đủ dữ liệu theo dõi.{" "}
                    <button className="underline" onClick={bundleState.retry}>Thử lại</button>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 rounded-[var(--radius-card)] bg-[var(--surface-inset)]">
                    <span className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
                      Số ngày chấm UAS7
                    </span>
                    <strong className="text-xl font-bold base-mono text-[var(--hospital-navy)]">
                      {record.uas7 === null ? "—" : `${record.uas7.length} ngày`}
                    </strong>
                  </div>
                  <div className="p-4 rounded-[var(--radius-card)] bg-[var(--surface-inset)]">
                    <span className="text-xs font-semibold text-[var(--color-text-muted)] block mb-1">
                      Khảo sát UCT gần nhất
                    </span>
                    <strong className="text-xl font-bold base-mono text-[var(--hospital-navy)]">
                      {record.uct === null ? "—" : record.uct[0]?.score_uct != null ? `${record.uct[0].score_uct}/16 điểm` : "Chưa có"}
                    </strong>
                  </div>
                </div>
                {record.prescriptions?.length > 0 && (
                  <div className="pt-3 border-t border-[var(--base-border-opaque)]">
                    <h3 className="text-sm font-semibold text-[var(--hospital-navy)] mb-2">
                      Đơn thuốc đã kê ({record.prescriptions.length})
                    </h3>
                    <div className="flex flex-col gap-2">
                      {record.prescriptions.map((rx) => (
                        <div key={rx.ma_don_thuoc} className="text-sm text-[var(--color-text-primary)]">
                          <span className="base-mono font-semibold">Đơn #{rx.ma_don_thuoc}:</span>{" "}
                          {(rx.items || []).map((i) => i.ten_thuoc).join(", ") || "Không có thuốc"}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </LoadState>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !deleting && setConfirmOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        variant="destructive"
        title="Xác nhận xóa bệnh án"
        message={`Xóa bệnh án HS-${recordId}${record?.patient_name ? " của " + record.patient_name : ""}? Bạn không thể khôi phục bệnh án sau khi xóa.`}
        confirmLabel="Xóa bệnh án"
        cancelLabel="Hủy"
      />
      <SessionDetailModal
        session={selectedSession?.session}
        stt={selectedSession?.stt}
        onClose={() => setSelectedSession(null)}
      />
    </div>
  );
}
