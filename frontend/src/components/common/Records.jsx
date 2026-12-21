import RecordDetailAction from "./RecordDetailAction";
import { useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Activity,
  Calendar,
  ChevronDown,
  ClipboardList,
  Eye,
  FileText,
  Pill,
  Plus,
} from "lucide-react";
import { patientRecordPage, belongsToRecord } from "./recordScope";
import RecordTabs from "./RecordTabs";
import LoadState from "./LoadState";
import SessionDetailModal from "./SessionDetailModal";
import { medicalRecordService, doctorService, patientTrackingService, getStoredUser } from "../../services";
import { useList, useResource } from "../../hooks/useList";
import { withSource } from "../../utils/navigation";
import { readSearchPages } from "../../utils/searchUtils";
import {
  CLINICAL_TYPE_FILTER_OPTIONS,
  inDateRange,
  isDateRangeInvalid,
  normalizeClinicalType,
  normalizeGender,
} from "../../utils/filterUtils";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  DatePicker,
  FilterPanel,
  Input,
  Modal,
  Pagination,
  Select,
  StatusBadge,
  TableHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Textarea,
  Tooltip,
  TruncatedText,
  getClinicalTypeMeta,
  getMedicalRecordStatusMeta,
} from "../../ds2/index";
import "../../ds2/RecordOverview.css";

function shortDate(value) {
  if (!value) return "—";
  const text = String(value);
  const parsed = new Date(text.length === 10 ? text + "T00:00:00" : text);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString("vi-VN");
}

function formatDateTime(value) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "—"
    : parsed.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
}

function scoreTone(score) {
  if (score == null) return "neutral";
  const value = Number(score);
  if (value === 0) return "active";
  if (value <= 2) return "info";
  if (value <= 4) return "warning";
  return "critical";
}

export function Records() {
  const { patientId } = useParams();
  const { params, page, limit, change, setPage, setLimit } = useList();
  const requestedStatus = params.get("status");
  const status = requestedStatus === "all" ? "" : requestedStatus || "";
  const type = params.get("type") || "all";
  const doctor = params.get("doctor") || "all";
  const fromDate = params.get("fromDate") || "";
  const toDate = params.get("toDate") || "";
  const [draft, setDraft] = useState(null);
  const dateError = isDateRangeInvalid(draft?.fromDate, draft?.toDate);
  const activeFilterCount =
    Number(Boolean(status)) +
    Number(type !== "all") +
    Number(doctor !== "all") +
    Number(Boolean(fromDate || toDate));
  const hasExtraFilter = type !== "all" || doctor !== "all" || Boolean(fromDate || toDate);
  const clearFilters = () =>
    change({ status: "", type: "", doctor: "", fromDate: "", toDate: "" });
  const userId = getStoredUser().user_id;
  const state = useResource(async (signal) => {
    const cfg = { signal, silent: true };
    if (!hasExtraFilter) {
      return patientId
        ? medicalRecordService.listRecords({ page, limit, patient_id: patientId, status: status || undefined }, cfg)
        : patientRecordPage(medicalRecordService, userId, { page, limit, status }, cfg);
    }
    let allRows;
    if (patientId) {
      allRows = await readSearchPages(
        (n, size) =>
          medicalRecordService.listRecords(
            { page: n, limit: size, patient_id: patientId, status: status || undefined },
            cfg,
          ),
        (r) => r.medical_record_id,
        signal,
      );
    } else {
      if (!/^[1-9]\d*$/.test(String(userId))) {
        throw new Error("Thiếu mã tài khoản bệnh nhân.");
      }
      const history = await medicalRecordService.getPatientHistory(userId, cfg);
      allRows = history.filter(
        (row) =>
          (row.patient_id == null || String(row.patient_id) === String(userId)) &&
          (!status || row.status === status),
      );
    }
    const filtered = allRows.filter((row) => {
      const docName = row.assigned_doctor_name || row.doctor_name || "";
      const rowType = normalizeClinicalType(row.clinical_type || row.loai_benh_an);
      return (
        (type === "all" || rowType === type) &&
        (doctor === "all" ||
          (doctor === "unassigned" ? !docName : docName === doctor)) &&
        inDateRange(row.created_at, fromDate, toDate)
      );
    });
    return {
      items: filtered.slice((page - 1) * limit, page * limit),
      total: filtered.length,
      doctorPool: allRows,
    };
  }, [page, limit, patientId, status, type, doctor, fromDate, toDate, userId, hasExtraFilter]);
  const { items = [], total = 0, doctorPool } = state.data || {};
  const doctorOptions = [
    ...new Set(
      (doctorPool || items)
        .map((r) => r.assigned_doctor_name || r.doctor_name)
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, "vi"));

  return (
    <div className="v2-records-page">
      <header className="v2-records-head">
        {patientId ? (
          <div className="v2-records-title-group">
            <h1>Hồ sơ bệnh nhân</h1>
            <span className="v2-patient-code">BN-{patientId}</span>
          </div>
        ) : (
          <h1>Hồ sơ khám</h1>
        )}
        {!patientId && (
          <Link to="/patient/screening?mode=new" style={{ textDecoration: "none" }}>
            <Button variant="primary" leadingIcon={<Plus size={18} />}>
              Tạo hồ sơ mới
            </Button>
          </Link>
        )}
      </header>

      {patientId && <NewRecord key={patientId} patientId={patientId} />}

      <section className="v2-records-card">
        <TableHeader title="Danh sách hồ sơ khám">
          <FilterPanel
            open={Boolean(draft)}
            activeCount={activeFilterCount}
            onOpen={() =>
              setDraft({ status: status || "all", type, doctor, fromDate, toDate })
            }
            onCancel={() => setDraft(null)}
            onReset={() =>
              setDraft({
                status: "all",
                type: "all",
                doctor: "all",
                fromDate: "",
                toDate: "",
              })
            }
            onApply={() => {
              if (dateError) return;
              change({
                status: draft.status === "all" ? "" : draft.status,
                type: draft.type === "all" ? "" : draft.type,
                doctor: draft.doctor === "all" ? "" : draft.doctor,
                fromDate: draft.fromDate || "",
                toDate: draft.toDate || "",
              });
              setDraft(null);
            }}
          >
            <Select
              label="Trạng thái hồ sơ"
              value={draft?.status ?? (status || "all")}
              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "pending", label: "Chờ tiếp nhận" },
                { value: "in_progress", label: patientId ? "Đang phụ trách" : "Đang điều trị" },
                { value: "completed", label: "Hoàn thành" },
                { value: "draft", label: "Bản nháp" },
                { value: "cancelled", label: "Đã hủy" },
              ]}
            />
            <Select
              label="Thể bệnh"
              value={draft?.type ?? type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value })}
              options={CLINICAL_TYPE_FILTER_OPTIONS}
            />
            <Select
              label="Bác sĩ phụ trách"
              searchable
              value={draft?.doctor ?? doctor}
              onChange={(e) => setDraft({ ...draft, doctor: e.target.value })}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "unassigned", label: "Chưa phân công" },
                ...doctorOptions.map((name) => ({ value: name, label: name })),
              ]}
            />
            <div className="v2-filter-row">
              <DatePicker
                label="Ngày tạo từ"
                value={draft?.fromDate ?? fromDate}
                max={draft?.toDate || undefined}
                onChange={(e) =>
                  setDraft({ ...draft, fromDate: e.target.value })
                }
              />
              <DatePicker
                label="Đến ngày"
                value={draft?.toDate ?? toDate}
                min={draft?.fromDate || undefined}
                onChange={(e) => setDraft({ ...draft, toDate: e.target.value })}
              />
            </div>
            {dateError && (
              <p role="alert" className="v2-field-error">
                Ngày bắt đầu không được lớn hơn ngày kết thúc.
              </p>
            )}
          </FilterPanel>
          {activeFilterCount > 0 && (
            <Button variant="ghost" onClick={clearFilters}>
              Xóa bộ lọc
            </Button>
          )}
        </TableHeader>

        <LoadState {...state}>
          {!items.length ? (
            <div className="v2-records-empty">
              <p>{activeFilterCount > 0 ? "Không có hồ sơ phù hợp bộ lọc." : "Chưa có hồ sơ khám."}</p>
              {activeFilterCount > 0 && (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Xóa bộ lọc
                </Button>
              )}
            </div>
          ) : (
            <Table
              aria-label="Danh sách hồ sơ khám"
              minWidth={820}
              stickyActions
              containerStyle={{ border: 0, borderRadius: 0, boxShadow: "none" }}
            >
              <TableHead>
                <TableRow>
                  <TableCell header>Mã hồ sơ</TableCell>
                  <TableCell header>Ngày tạo</TableCell>
                  <TableCell header>Thể bệnh</TableCell>
                  <TableCell header>Bác sĩ phụ trách</TableCell>
                  <TableCell header>Trạng thái</TableCell>
                  <TableCell header align="right" width={140}>
                    <span className="sr-only">Thao tác</span>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((r) => {
                  const cMeta = getClinicalTypeMeta(r.clinical_type || r.loai_benh_an);
                  return (
                    <TableRow key={r.medical_record_id}>
                      <TableCell>
                        <span className="v2-records-code">{r.record_code || `HS-${r.medical_record_id}`}</span>
                      </TableCell>
                      <TableCell>
                        <span className="v2-records-date">{shortDate(r.created_at)}</span>
                      </TableCell>
                      <TableCell>
                        <Tooltip content={cMeta.label}>
                          <span>{cMeta.shortLabel}</span>
                        </Tooltip>
                      </TableCell>
                      <TableCell>
                        <TruncatedText
                          text={r.assigned_doctor_name || r.doctor_name || "Chưa phân công"}
                          maxWidthClass="max-w-[200px]"
                        />
                      </TableCell>
                      <TableCell>
                        <StatusBadge {...getMedicalRecordStatusMeta(r.status, { doctor: Boolean(patientId) })} dot />
                      </TableCell>
                      <TableCell align="right">
                        <RecordDetailAction
                          code={r.record_code || `HS-${r.medical_record_id}`}
                          to={withSource(patientId
                            ? `/doctor/overview?recordId=${r.medical_record_id}`
                            : `/patient/records/${r.medical_record_id}`)}
                        />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
          <Pagination
            currentPage={page}
            pageSize={limit}
            totalItems={total}
            onPageChange={setPage}
            onPageSizeChange={setLimit}
          />
        </LoadState>
      </section>
    </div>
  );
}

function formatGenderLabel(raw) {
  const normalized = normalizeGender(raw);
  if (normalized === "male") return "Nam";
  if (normalized === "female") return "Nữ";
  return "";
}

function computeAge(dob, yearOfBirth) {
  const year =
    yearOfBirth != null && Number.isFinite(Number(yearOfBirth))
      ? Number(yearOfBirth)
      : dob
        ? new Date(String(dob).length === 10 ? `${dob}T00:00:00` : dob).getFullYear()
        : NaN;
  if (!Number.isFinite(year) || year < 1900 || year > new Date().getFullYear()) return null;
  return new Date().getFullYear() - year;
}

function PatientFact({ label, value, tooltip, className = "", sub }) {
  const display = value || "—";
  const body = (
    <span className={`v2-patient-fact-val${value ? "" : " is-empty"}`}>{display}</span>
  );
  return (
    <div className={`v2-patient-fact${className ? ` ${className}` : ""}`}>
      <dt>{label}</dt>
      <dd>
        {value && (tooltip || display) ? (
          <Tooltip content={tooltip || display}>{body}</Tooltip>
        ) : (
          body
        )}
        {sub ? <span className="v2-patient-fact-sub">{sub}</span> : null}
      </dd>
    </div>
  );
}

function NewRecord({ patientId }) {
  const patient = useResource(signal => medicalRecordService.getPatientDetail(patientId, { signal, silent: true }), [patientId]);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [type, setType] = useState("");

  async function open() {
    setBusy(true);
    try {
      const row = await doctorService.openRecord(patientId, type);
      setConfirmOpen(false);
      navigate(withSource(`/doctor/overview?recordId=${row.medical_record_id}`));
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  const p = patient.data || {};
  const fullName = p.full_name || p.ho_ten || `BN-${patientId}`;
  const phone = p.phone || p.so_dien_thoai || "";
  const genderLabel = formatGenderLabel(p.gender || p.gioi_tinh);
  const dobRaw = p.date_of_birth || p.ngay_sinh || "";
  const yob = p.year_of_birth ?? null;
  const age = computeAge(dobRaw, yob);
  const dobDisplay = dobRaw ? shortDate(dobRaw) : yob ? String(yob) : "";
  const ageDisplay = age != null ? `${age} tuổi` : "";
  const allergy = p.tien_su_di_ung || p.allergy_history || "";

  return (
    <LoadState {...patient}>
      <section className="v2-patient-card" aria-label="Thông tin bệnh nhân">
        <div className="v2-new-record">
          <div className="v2-new-record-head">
            <Avatar name={fullName} size="lg" />
            <div className="v2-new-record-info">
              <strong>{fullName}</strong>
              <div className="v2-patient-id-row">
                <span>Mã bệnh nhân</span>
                <span className="v2-patient-code">BN-{patientId}</span>
              </div>
            </div>
          </div>
          <div className="v2-new-record-controls">
            <Select
              aria-label="Thể bệnh của đợt mới"
              value={type}
              onChange={e => setType(e.target.value)}
              placeholder="Chọn thể bệnh"
              options={[
                { value: "CAP", label: "Mày đay cấp tính" },
                { value: "MAN", label: "Mày đay mạn tính" },
              ]}
            />
            <Button
              variant="primary"
              loading={busy}
              disabled={busy || !type || !patient.data?.ma_tai_khoan}
              onClick={() => setConfirmOpen(true)}
              leadingIcon={<Plus size={18} />}
            >
              Tạo đợt điều trị
            </Button>
          </div>
        </div>

        <dl className="v2-patient-facts">
          <PatientFact label="Số điện thoại" value={phone} />
          <PatientFact label="Giới tính" value={genderLabel} />
          <PatientFact label="Ngày sinh" value={dobDisplay} />
          <PatientFact label="Tuổi" value={ageDisplay} />
          {allergy && (
            <PatientFact
              label="Tiền sử dị ứng"
              value={allergy}
              className="is-span-full"
            />
          )}
        </dl>

        {patient.data && !patient.data.ma_tai_khoan && (
          <div className="v2-patient-card-alert">
            <Alert variant="warning" message="Chưa có tài khoản liên kết để tạo đợt điều trị." />
          </div>
        )}
      </section>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => !busy && setConfirmOpen(false)}
        onConfirm={open}
        loading={busy}
        title="Xác nhận tạo đợt điều trị"
        message={`Tạo đợt điều trị mới cho ${fullName} (BN-${patientId})?`}
        confirmLabel="Tạo đợt điều trị"
        cancelLabel="Hủy"
      />
    </LoadState>
  );
}

function toLocalDateTimeInput(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function Sessions({ id, onCreate }) {
  const state = useResource(signal => medicalRecordService.getSessions(id, { signal, silent: true }), [id]);
  const [saving, setSaving] = useState(false);
  const [confirmCreateOpen, setConfirmCreateOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState(null);
  const [sessionForm, setSessionForm] = useState(() => ({
    ngay_kham: toLocalDateTimeInput(),
    ngay_hen_tai_kham: "",
    dan_do: "",
    tom_tat_buoi_kham: "",
  }));
  const { page, limit, setPage, setLimit } = useList(5);
  const rows = [...(state.data || [])].sort((a, b) => b.lan_kham_thu - a.lan_kham_thu);

  function openCreateSessionModal() {
    setSessionForm({
      ngay_kham: toLocalDateTimeInput(),
      ngay_hen_tai_kham: "",
      dan_do: "",
      tom_tat_buoi_kham: "",
    });
    setConfirmCreateOpen(true);
  }

  async function create(event) {
    event?.preventDefault();
    setSaving(true);
    try {
      await doctorService.checkOwnership(id);
      await medicalRecordService.createSession(id, {
        ngay_kham: sessionForm.ngay_kham || undefined,
        ngay_hen_tai_kham: sessionForm.ngay_hen_tai_kham || null,
        dan_do: sessionForm.dan_do.trim() || null,
        tom_tat_buoi_kham: sessionForm.tom_tat_buoi_kham.trim() || null,
      });
      toast.success(rows.length ? "Đã mở phiên tái khám mới." : "Đã mở phiên khám mới.");
      setConfirmCreateOpen(false);
      setPage(1);
      state.retry();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="v2-record-section">
      <div className="v2-record-section-head">
        <div className="v2-record-section-title">
          <span className="v2-record-section-icon" aria-hidden="true">
            <Calendar size={18} />
          </span>
          <h2>Các lần khám</h2>
        </div>
        {onCreate && state.data && (
          <Button variant="primary" size="sm" loading={saving} disabled={saving} onClick={openCreateSessionModal} leadingIcon={<Plus size={16} />}>
            {rows.length ? "Mở phiên tái khám" : "Mở phiên khám"}
          </Button>
        )}
      </div>

      <LoadState {...state}>
        {!rows.length ? (
          <p className="v2-track-empty">Chưa có phiên khám.</p>
        ) : (
          <Table aria-label="Các lần khám" minWidth={640} stickyActions>
            <TableHead>
              <TableRow>
                <TableCell header>STT</TableCell>
                <TableCell header>Ngày giờ khám</TableCell>
                <TableCell header>Bác sĩ</TableCell>
                <TableCell header>Hẹn tái khám</TableCell>
                <TableCell header align="right" width={140}>
                  <span className="sr-only">Thao tác</span>
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.slice((page - 1) * limit, page * limit).map((row, idx) => {
                const stt = row.lan_kham_thu ?? (page - 1) * limit + idx + 1;
                return (
                  <TableRow key={row.ma_phien_kham || idx}>
                    <TableCell>
                      <span className="v2-records-code">{stt}</span>
                    </TableCell>
                    <TableCell>
                      {row.ngay_kham ? (
                        <Tooltip content={new Date(row.ngay_kham).toLocaleString("vi-VN")}>
                          <span className="v2-records-date">{formatDateTime(row.ngay_kham)}</span>
                        </Tooltip>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      <TruncatedText text={row.ten_bac_si || "—"} maxWidthClass="max-w-[200px]" />
                    </TableCell>
                    <TableCell>
                      <span className="v2-records-date">{shortDate(row.ngay_hen_tai_kham)}</span>
                    </TableCell>
                    <TableCell align="right">
                      <Button
                        variant="secondary"
                        size="sm"
                        iconOnly
                        title="Xem chi tiết"
                        leadingIcon={<Eye size={15} />}
                        onClick={() => setSelectedSession({ session: row, stt })}
                      >
                        Xem chi tiết
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        <Pagination
          currentPage={page}
          pageSize={limit}
          totalItems={rows.length}
          onPageChange={setPage}
          onPageSizeChange={setLimit}
        />
      </LoadState>
      <SessionDetailModal
        session={selectedSession?.session}
        stt={selectedSession?.stt}
        onClose={() => setSelectedSession(null)}
      />
      <Modal
        open={confirmCreateOpen}
        onClose={() => !saving && setConfirmCreateOpen(false)}
        title={rows.length ? `Mở phiên tái khám (HS-${id})` : `Mở phiên khám (HS-${id})`}
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setConfirmCreateOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" form="doctor-open-session-form" variant="primary" loading={saving} disabled={saving}>
              {rows.length ? "Mở phiên tái khám" : "Mở phiên khám"}
            </Button>
          </>
        }
      >
        <form id="doctor-open-session-form" onSubmit={create} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Ngày giờ khám"
              type="datetime-local"
              value={sessionForm.ngay_kham}
              onChange={(e) => setSessionForm((prev) => ({ ...prev, ngay_kham: e.target.value }))}
            />
            <Input
              label="Ngày giờ hẹn tái khám"
              type="datetime-local"
              min={toLocalDateTimeInput()}
              value={sessionForm.ngay_hen_tai_kham}
              onChange={(e) => setSessionForm((prev) => ({ ...prev, ngay_hen_tai_kham: e.target.value }))}
              helperText="Hệ thống sẽ nhắc bạn và bệnh nhân khi gần đến hẹn."
            />
          </div>
          <Textarea
            label="Ghi chú hẹn tái khám / Dặn dò cho bệnh nhân"
            rows={3}
            value={sessionForm.dan_do}
            onChange={(e) => setSessionForm((prev) => ({ ...prev, dan_do: e.target.value }))}
            placeholder="VD: Nhắc bệnh nhân tái khám đúng hẹn, mang theo đơn thuốc cũ và ghi nhận nhật ký UAS7..."
          />
          <Textarea
            label="Tóm tắt buổi khám (tùy chọn)"
            rows={2}
            value={sessionForm.tom_tat_buoi_kham}
            onChange={(e) => setSessionForm((prev) => ({ ...prev, tom_tat_buoi_kham: e.target.value }))}
            placeholder="Ghi nhận ngắn tình trạng lâm sàng khi mở phiên..."
          />
        </form>
      </Modal>
    </section>
  );
}

export function DoctorOverview({ history = false }) {
  const { params } = useList();
  const id = params.get("recordId");
  const state = useResource(signal => doctorService.getHydratedRecordById(id, null, { signal, silent: true }), [id]);
  const r = state.data;
  const mine = r?.status === "in_progress" && Number(r.assigned_doctor_id) === Number(getStoredUser().user_id);
  const [busy, setBusy] = useState(false);

  async function accept() {
    setBusy(true);
    try {
      await doctorService.acceptRecord(id);
      toast.success(`Đã tiếp nhận HS-${id}`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
      state.retry();
    }
  }

  return (
    <LoadState {...state}>
      {r && (
        <div className="v2-record-detail">
          <RecordTabs record={r}>
            {r.status === "pending" && (
              <Button variant="primary" loading={busy} disabled={busy} onClick={accept}>
                Tiếp nhận ca
              </Button>
            )}
          </RecordTabs>

          {history ? (
            <>
              <Sessions id={id} onCreate={mine} />
              <PastOrders id={id} />
            </>
          ) : (
            <div className="v2-record-grid">
              <section className="v2-record-section">
                <div className="v2-record-section-head">
                  <div className="v2-record-section-title">
                    <span className="v2-record-section-icon" aria-hidden="true">
                      <FileText size={18} />
                    </span>
                    <h2>Tóm tắt bệnh án</h2>
                  </div>
                  {(() => {
                    const cMeta = getClinicalTypeMeta(r.clinical_type || r.loai_benh_an);
                    return (
                      <Tooltip content={cMeta.label}>
                        <Badge variant="neutral">{cMeta.shortLabel}</Badge>
                      </Tooltip>
                    );
                  })()}
                </div>

                <div className="v2-record-meta-grid">
                  <div className="v2-record-meta-item">
                    <span>Mã bệnh án</span>
                    <strong>{r.record_code || `HS-${id}`}</strong>
                  </div>
                  <div className="v2-record-meta-item">
                    <span>Ngày tạo hồ sơ</span>
                    <strong>{shortDate(r.created_at)}</strong>
                  </div>
                  <div className="v2-record-meta-item">
                    <span>Bác sĩ phụ trách</span>
                    <strong>{r.assigned_doctor_name || "Chưa phân công"}</strong>
                  </div>
                  <div className="v2-record-meta-item">
                    <span>Phòng khám</span>
                    <strong>{r.room_name || "Chưa phân phòng"}</strong>
                  </div>
                </div>

                <div
                  className="v2-summary-note"
                  data-empty={!(r.instructions || r.diagnosis)}
                >
                  {r.instructions || r.diagnosis || "Chưa có kết luận chẩn đoán."}
                </div>

                {r.answersUnavailable ? (
                  <Alert
                    variant="error"
                    message="Không tải được câu trả lời sàng lọc."
                    actions={[{ label: "Thử lại", onClick: state.retry }]}
                  />
                ) : (
                  r.answers?.length > 0 && (
                    <details className="v2-accordion">
                      <summary>
                        <span>
                          <ClipboardList size={16} aria-hidden="true" style={{ display: "inline", verticalAlign: "-3px", marginRight: 8 }} />
                          Câu trả lời sàng lọc ({r.answers.length})
                        </span>
                        <ChevronDown size={17} aria-hidden="true" />
                      </summary>
                      <div className="v2-accordion-body">
                        <dl className="v2-answers-list">
                          {r.answers.map((a, i) => (
                            <div key={a.question_id || i}>
                              <dt>{a.question_text || a.question_id}</dt>
                              <dd>{a.answer_text || "—"}</dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    </details>
                  )
                )}
              </section>

              <RecordTrackingSummary recordId={id} patientId={r.patient_id} />
            </div>
          )}
        </div>
      )}
    </LoadState>
  );
}

function RecordTrackingSummary({ recordId, patientId }) {
  const state = useResource(async (signal) => {
    if (!patientId) throw new Error("Thiếu mã bệnh nhân");
    const cfg = { params: { medical_record_id: recordId }, signal, silent: true };
    const [uas, aas, uct] = await Promise.allSettled([
      patientTrackingService.getUas7PatientScores(patientId, cfg),
      patientTrackingService.getAasPatientScores(patientId, cfg),
      patientTrackingService.getUctSurveys({ patient_id: patientId, medical_record_id: recordId }, { signal, silent: true }),
    ]);
    const scoped = (result, date) =>
      result.status === "rejected"
        ? null
        : result.value
            .filter(x => belongsToRecord(x, recordId))
            .sort((a, b) => String(b[date] || "").localeCompare(String(a[date] || "")));
    return {
      uas: scoped(uas, "score_date"),
      aas: scoped(aas, "ngay_theo_doi"),
      uct: scoped(uct, "created_at"),
    };
  }, [recordId, patientId]);

  const data = state.data;
  const unavailable = label => (
    <Alert
      variant="error"
      message={`Không tải được ${label}.`}
      actions={[{ label: "Thử lại", onClick: state.retry }]}
    />
  );

  return (
    <section className="v2-record-section">
      <div className="v2-record-section-head">
        <div className="v2-record-section-title">
          <span className="v2-record-section-icon" aria-hidden="true">
            <Activity size={18} />
          </span>
          <h2>Diễn biến gần đây</h2>
        </div>
      </div>

      <LoadState {...state}>
        {data && (
          <div className="v2-tracking-stack">
            <section className="v2-track-card">
              <div className="v2-track-card-head">
                <h3>Nhật ký UAS</h3>
                {data.uas && <Badge variant="neutral">{data.uas.length} ngày</Badge>}
              </div>
              {!data.uas ? (
                unavailable("nhật ký UAS")
              ) : !data.uas.length ? (
                <p className="v2-track-empty">Chưa có nhật ký UAS.</p>
              ) : (
                <div className="v2-track-rows">
                  {data.uas.slice(0, 7).map((row, i) => {
                    const score =
                      row.daily_score ??
                      (row.hss7 != null && row.iss7 != null ? Number(row.hss7) + Number(row.iss7) : null);
                    return (
                      <div className="v2-track-row" key={i}>
                        <span>{shortDate(row.score_date)}</span>
                        <div className="v2-metric-group">
                          <span className="v2-metric-chip">
                            <span>HSS</span>
                            <strong>{row.hss7 ?? "—"}</strong>
                          </span>
                          <span className="v2-metric-chip">
                            <span>ISS</span>
                            <strong>{row.iss7 ?? "—"}</strong>
                          </span>
                        </div>
                        <Badge variant={scoreTone(score)}>UAS {score ?? "—"}/6</Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="v2-track-card">
              <div className="v2-track-card-head">
                <h3>Nhật ký AAS</h3>
                {data.aas && <Badge variant="neutral">{data.aas.length} ngày</Badge>}
              </div>
              {!data.aas ? (
                unavailable("nhật ký AAS")
              ) : !data.aas.length ? (
                <p className="v2-track-empty">Chưa có nhật ký AAS.</p>
              ) : (
                <div className="v2-track-rows">
                  {data.aas.slice(0, 7).map((row, i) => (
                    <div className="v2-track-row" key={i}>
                      <span>{shortDate(row.ngay_theo_doi)}</span>
                      <Badge variant={Number(row.diem_aas_ngay) > 0 ? "warning" : "active"}>
                        AAS {row.diem_aas_ngay ?? "—"}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="v2-track-card">
              <div className="v2-track-card-head">
                <h3>Khảo sát UCT</h3>
                {data.uct && <Badge variant="neutral">{data.uct.length} lần</Badge>}
              </div>
              {!data.uct ? (
                unavailable("khảo sát UCT")
              ) : !data.uct.length ? (
                <p className="v2-track-empty">Chưa có khảo sát UCT.</p>
              ) : (
                <div className="v2-track-rows">
                  {data.uct.slice(0, 5).map((row, i) => {
                    const controlled = row.score_uct != null && Number(row.score_uct) >= 12;
                    return (
                      <div className="v2-track-row" key={row.id || i}>
                        <span>{shortDate(row.created_at)}</span>
                        {row.score_uct == null ? (
                          <Badge variant="neutral">Chưa có điểm</Badge>
                        ) : (
                          <div className="v2-uct-result">
                            <strong className="v2-uct-score">{row.score_uct}/16</strong>
                            <Badge variant={controlled ? "active" : "warning"}>
                              {controlled ? "Kiểm soát tốt" : "Chưa kiểm soát"}
                            </Badge>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </LoadState>
    </section>
  );
}

function PastOrders({ id }) {
  const state = useResource(signal => medicalRecordService.getPrescriptionsByRecord(id, { signal, silent: true }), [id]);
  return (
    <section className="v2-record-section">
      <div className="v2-record-section-head">
        <div className="v2-record-section-title">
          <span className="v2-record-section-icon" aria-hidden="true">
            <Pill size={18} />
          </span>
          <h2>Đơn đã kê trong đợt</h2>
        </div>
      </div>
      <LoadState {...state}>
        {!state.data?.length ? (
          <p className="v2-track-empty">Chưa có đơn thuốc.</p>
        ) : (
          <div className="v2-sessions-list">
            {state.data.map((rx, i) => (
              <details key={rx.ma_don_thuoc || i} className="v2-accordion">
                <summary>
                  <span className="v2-rx-summary-title">
                    <strong>Đơn #{rx.ma_don_thuoc || i + 1}</strong>
                    {rx.ma_phien_kham ? (
                      <Badge variant="neutral">Phiên #{rx.ma_phien_kham}</Badge>
                    ) : null}
                  </span>
                  <ChevronDown size={17} aria-hidden="true" />
                </summary>
                <div className="v2-accordion-body">
                  {(rx.items || []).map((drug, j) => {
                    const dosage = drug.lieu_dung || drug.dosage;
                    const duration = drug.thoi_gian_dung || drug.duration;
                    return (
                      <div key={j} className="v2-rx-item">
                        <strong>{drug.ten_thuoc || drug.ten_thuoc_bo_sung || drug.drug_name}</strong>
                        {(dosage || duration) && (
                          <div className="v2-rx-sub">
                            {dosage && <span>{dosage}</span>}
                            {duration && <span>{duration}</span>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {rx.notes && <p>{rx.notes}</p>}
                </div>
              </details>
            ))}
          </div>
        )}
      </LoadState>
    </section>
  );
}
