import { PrescriptionSummary } from "./ClinicalSummary";
import "./clinical.css";
import { LoaderCircle, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import { belongsToRecord } from "../../components/common/recordScope";
import RecordTabs from "../../components/common/RecordTabs";
import LoadState from "../../components/common/LoadState";
import { returnPath, withSource } from "../../utils/navigation";
import { useList } from "../../hooks/useList";
import { getStoredUser } from "../../services/apiClient";
import { useState, useEffect, useCallback } from "react";
import { TriangleAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import Pagination from "../../components/ui/Pagination";
import {
  doctorService,
  isForbiddenError,
  isNotFoundError,
  medicalRecordService,
  patientTrackingService,
} from "../../services";
import {
  FilterPanel,
  Select,
  TableHeader,
  Button,
  StatusBadge,
  getMedicalRecordStatusMeta,
  getClinicalTypeMeta,
  Modal,
  ExpandableSearchForm,
  TruncatedText,
  TableSkeleton,
  DetailSkeleton,
  EmptyState,
  ConfirmDialog,
  TableActionMenu,
} from "../../components/ui";
import { filterAndRankEndToEnd } from "../../utils/searchUtils";
import { UAS7_BANDS, getUas7Band } from "../../utils/uas7";
import {
  CLINICAL_TYPE_FILTER_OPTIONS,
  normalizeClinicalType,
  normalizeGender,
} from "../../utils/filterUtils";

const rxScoreBands = [...UAS7_BANDS].reverse().concat(getUas7Band(null));

function computeAge(dob) {
  if (!dob) return "—";
  const birthYear = new Date(dob).getFullYear();
  if (Number.isNaN(birthYear)) return "—";
  return Math.max(0, new Date().getFullYear() - birthYear);
}

export default function DoctorPrescription() {
  const navigate = useNavigate();
  const [saved,setSaved] = useState({diagnosis:"",notes:""});
  const { params:searchParams, page:currentPage, limit:pageSize, setPage:setCurrentPage, setLimit:setPageSize, change } = useList();
  const from = returnPath(searchParams.get("from"), "doctor");
  const statusFilter = searchParams.get("status") || "all";
  const genderFilter = searchParams.get("gender") || "all";
  const typeFilter = searchParams.get("type") || "all";
  const uasFilter = searchParams.get("uas") || "all";
  const [filterDraft, setFilterDraft] = useState(null);
  const activeFilterCount =
    Number(statusFilter !== "all") +
    Number(genderFilter !== "all") +
    Number(typeFilter !== "all") +
    Number(uasFilter !== "all");
  const searchQuery = searchParams.get("q") || "";
  const setSearchQuery = q => change({q},true);
  const [listError,setListError] = useState(null);
  const urlRecordId = searchParams.get("recordId");

  const [queueRecords, setQueueRecords] = useState([]);
  const [directRecord, setDirectRecord] = useState(null);
  const [directRecordLoading, setDirectRecordLoading] = useState(Boolean(urlRecordId));
  const [directRecordError, setDirectRecordError] = useState(null);
  const [selectedId, setSelectedId] = useState(urlRecordId || null);
  const [loading, setLoading] = useState(true);
  const [savingRx, setSavingRx] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);

  const [missingDiagnosis, setMissingDiagnosis] = useState(false);
  const [diagnosis, setDiagnosis] = useState("");
  const [doctorNotes, setDoctorNotes] = useState("");

  const [prescriptions, setPrescriptions] = useState([]);
  const [rxSavedOnce, setRxSavedOnce] = useState(false);
  const [latestUct, setLatestUct] = useState(null);

  const [newDrug, setNewDrug] = useState({
    name: "",
    dosage: "",
    quantity: "",
    instructions: "",
  });
  const [showAddDrug, setShowAddDrug] = useState(false);

  const loadDirectRecord = useCallback(async (targetId, listSnapshot = [], signal = null) => {
    if (!targetId) {
      setDirectRecord(null);
      setDirectRecordError(null);
      setDirectRecordLoading(false);
      return;
    }
    setDirectRecordLoading(true);
    setDirectRecordError(null);
    const queueMatched =
      listSnapshot.find((r) => String(r.medical_record_id) === String(targetId)) || null;
    try {
      const hydrated = await doctorService.getHydratedRecordById(targetId, queueMatched, {
        silent: true,
        signal,
      });
      if (signal?.aborted) return;
      setDirectRecord(hydrated);
    } catch (err) {
      if (err?.code === "ERR_CANCELED" || signal?.aborted) return;
      setDirectRecord(null);
      if (isNotFoundError(err)) {
        setDirectRecordError({
          kind: "not_found",
          message: err.message || `Không tìm thấy hồ sơ bệnh án #${targetId}.`,
        });
      } else if (isForbiddenError(err)) {
        setDirectRecordError({
          kind: "forbidden",
          message: err.message || "Bạn không có quyền truy cập hồ sơ bệnh án này.",
        });
      } else {
        setDirectRecordError({
          kind: "error",
          message: err.message || "Không thể tải chi tiết hồ sơ bệnh án.",
        });
      }
    } finally {
      if (!signal?.aborted) setDirectRecordLoading(false);
    }
  }, []);

  const loadQueue = useCallback(async (signal = null) => {
    setLoading(true);
    try {
      const list = await doctorService.getQueue(
        { status: "all", include_completed: "true" },
        { signal }
      );
      if (signal?.aborted) return [];
      setQueueRecords(list);
      return list;
    } catch (err) {
      if (err?.code !== "ERR_CANCELED" && !signal?.aborted) {
        if (!urlRecordId) setListError(err);
      }
      return [];
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function init() {
      const list = await loadQueue(controller.signal);
      if (!mounted || controller.signal.aborted) return;
      if (urlRecordId) {
        setSelectedId(String(urlRecordId));
        await loadDirectRecord(urlRecordId, list, controller.signal);
      } else {
        setSelectedId(null);
        setDirectRecord(null);
        setDirectRecordError(null);
        setDirectRecordLoading(false);
      }
    }

    init();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [urlRecordId, loadQueue, loadDirectRecord]);

  const handleSelectRecord = id => navigate(withSource(window.location.pathname + "?recordId=" + id));
  const handleBackToList = () => navigate(from);

  const queueMatch = selectedId
    ? queueRecords.find((r) => String(r.medical_record_id) === String(selectedId)) || null
    : null;
  const record = directRecord && (!selectedId || String(directRecord.medical_record_id) === String(selectedId))
    ? { ...(queueMatch || {}), ...directRecord }
    : null;
  const canEdit = directRecord?.status === "in_progress" && Boolean(directRecord.assigned_doctor_id)
    && Number(directRecord.assigned_doctor_id) === Number(getStoredUser().user_id);

  // Existing prescriptions are read only in History. A new order always starts empty.
  useEffect(() => {
    if (!record) return;

    setSaved({diagnosis:record.diagnosis || "",notes:record.doctor_notes || ""});
    setDiagnosis(record.diagnosis || "");
    setLatestUct(null);
    setDoctorNotes(record.doctor_notes || "");
    const controller = new AbortController();
    patientTrackingService
      .getUctSurveys(
        { patient_id: record.patient_id, medical_record_id: record.medical_record_id },
        { signal: controller.signal, silent: true }
      )
      .then((rows) => {
        if (controller.signal.aborted) return;
        const scoped = (Array.isArray(rows) ? rows : []).filter(
          (x) => belongsToRecord(x, record.medical_record_id)
        );
        setLatestUct(scoped[0] || null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [record?.medical_record_id, record?.patient_id]);

  const handleAddDrug = (e) => {
    e.preventDefault();
    if (!newDrug.name.trim() || !newDrug.dosage.trim() || !newDrug.quantity.trim()) return toast.error("Nhập tên thuốc, liều dùng và thời gian.");
    setPrescriptions([
      ...prescriptions,
      {
        drug_name: newDrug.name.trim(),
        dosage: newDrug.dosage.trim(),
        quantity: newDrug.quantity.trim(),
        instructions: newDrug.instructions.trim(),
      },
    ]);
    setRxSavedOnce(false);
    setNewDrug({ name: "", dosage: "", quantity: "", instructions: "" });
    setShowAddDrug(false);
    toast.success("Đã thêm thuốc vào danh mục kê đơn");
  };

  const handleRemoveDrug = (index) => {
    setPrescriptions(prescriptions.filter((_, i) => i !== index));
    setRxSavedOnce(false);
  };

  const persistPrescription = async () => {
    await doctorService.createPrescription(record.medical_record_id, {
      treatment_note: doctorNotes.trim(),
      items: prescriptions.map(p => ({
        drug_name:p.drug_name,
        dosage:p.instructions ? p.dosage + " — " + p.instructions : p.dosage,
        duration:p.quantity,
      })),
    });
    setRxSavedOnce(true);
  };

  function validateDiagnosis() {
    if (diagnosis.trim()) return true;
    setMissingDiagnosis(true);
    document.getElementById("rx-diagnosis")?.focus();
    return false;
  }

  const handleSavePrescription = async () => {
    if (!canEdit || savingRx || rxSavedOnce) return;
    if (!validateDiagnosis()) return;
    setSavingRx(true);
    try {
      await doctorService.checkOwnership(record.medical_record_id);
      await medicalRecordService.updateRecord(record.medical_record_id, {
        chan_doan_ban_dau_phong_kham: diagnosis.trim(),
        doctor_conclusion: diagnosis.trim(),
        doctor_notes: doctorNotes.trim() || undefined,
      });
      setSaved({diagnosis,notes:doctorNotes});
      if (prescriptions.length) {
        try {
          await persistPrescription();
          toast.success("Đã lưu đơn thuốc.");
        } catch {
          toast.error("Đã lưu kết luận. Chưa xác nhận được đơn thuốc, hãy kiểm tra Lịch sử trước khi gửi lại.");
        }
      } else toast.success("Đã lưu kết luận vào bệnh án đang điều trị.");
    } catch (error) {
      toast.error(error.message || "Không thể lưu đơn thuốc.");
    } finally { setSavingRx(false); }
  };

  const handleCompleteRecord = async () => {
    if (!canEdit || completing || savingRx || !diagnosis.trim()) return;
    setCompleting(true);
    try {
      await doctorService.checkOwnership(record.medical_record_id);
      if (prescriptions.length && !rxSavedOnce) await persistPrescription();
      await doctorService.completeRecord(record.medical_record_id, {
        doctor_conclusion: diagnosis.trim(),
        doctor_notes: doctorNotes.trim() || undefined,
      });
      toast.success("Đã chốt bệnh án " + record.record_code);
      navigate(from);
    } catch (error) {
      toast.error(error.message || "Không thể đóng bệnh án.");
    } finally { setCompleting(false); }
  };

  const statusScoped = queueRecords.filter(
    (r) =>
      (statusFilter === "all" || r.status === statusFilter) &&
      (genderFilter === "all" ||
        normalizeGender(r.raw_gender || r.gender) === genderFilter) &&
      (typeFilter === "all" ||
        normalizeClinicalType(r.clinical_type || r.loai_benh_an) ===
          typeFilter) &&
      (uasFilter === "all" || getUas7Band(r.uas7_total).key === uasFilter),
  );
  const filteredRecords = filterAndRankEndToEnd(statusScoped, searchQuery, (r) => [
    r.record_code,
    r.medical_record_id,
    r.patient_name,
    r.phone,
    r.diagnosis,
  ]);
  const paginatedRecords = filteredRecords.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );



  if (!urlRecordId && listError) return <LoadState error={listError} retry={() => window.location.reload()} />;
  if (urlRecordId && directRecordLoading && !record) {
    return <DetailSkeleton />;
  }

  if (urlRecordId && directRecordError && !record) {
    return (
      <div className="ds-card p-8 text-center space-y-4 max-w-xl mx-auto">
        <TriangleAlert size={24} aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-gray-900">
            {directRecordError.kind === "not_found"
              ? "Không tìm thấy hồ sơ bệnh án"
              : directRecordError.kind === "forbidden"
              ? "Không có quyền truy cập hồ sơ"
              : "Lỗi tải hồ sơ bệnh án"}
          </h2>
          <p className="text-xs text-gray-600">{directRecordError.message}</p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleBackToList}>
            Quay lại danh sách
          </Button>
          {directRecordError.kind === "error" && (
            <Button variant="primary" size="sm" onClick={() => loadDirectRecord(urlRecordId, queueRecords)}>
              Thử lại
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. MÀN HÌNH DANH SÁCH (KHI CHƯA CHỌN HỒ SƠ CỤ THỂ) */}
      {!record ? (
        <div className="space-y-6">
          <div className="base-hero">
            <div className="base-hero-content">
              <div>
                <h1 className="base-hero-title">Khám và đơn thuốc</h1>
              </div>
            </div>
          </div>

          {/* Bộ lọc & Tìm kiếm */}
          <div className="ds-card">
          <TableHeader title="Danh sách hồ sơ">
            <ExpandableSearchForm
              value={searchQuery}
              onChange={setSearchQuery}
              onSubmit={setSearchQuery}
              historyScope="doctor_prescriptions"
              placeholder="Mã hồ sơ, tên, SĐT"
              ariaLabel="Tìm hồ sơ khám và kê đơn"
            />
            <FilterPanel
              open={Boolean(filterDraft)}
              activeCount={activeFilterCount}
              onOpen={() =>
                setFilterDraft({
                  status: statusFilter,
                  gender: genderFilter,
                  type: typeFilter,
                  uas: uasFilter,
                })
              }
              onCancel={() => setFilterDraft(null)}
              onReset={() =>
                setFilterDraft({
                  status: "all",
                  gender: "all",
                  type: "all",
                  uas: "all",
                })
              }
              onApply={() => {
                change({
                  status: filterDraft.status === "all" ? "" : filterDraft.status,
                  gender: filterDraft.gender === "all" ? "" : filterDraft.gender,
                  type: filterDraft.type === "all" ? "" : filterDraft.type,
                  uas: filterDraft.uas === "all" ? "" : filterDraft.uas,
                });
                setFilterDraft(null);
              }}
            >
              <Select
                label="Trạng thái hồ sơ"
                value={filterDraft?.status ?? statusFilter}
                onChange={(e) =>
                  setFilterDraft({ ...filterDraft, status: e.target.value })
                }
                options={[
                  { value: "all", label: "Tất cả" },
                  { value: "pending", label: "Chờ tiếp nhận" },
                  { value: "in_progress", label: "Đang phụ trách" },
                  { value: "completed", label: "Hoàn thành" },
                  { value: "draft", label: "Bản nháp" },
                  { value: "cancelled", label: "Đã hủy" },
                ]}
              />
              <Select
                label="Giới tính"
                value={filterDraft?.gender ?? genderFilter}
                onChange={(e) =>
                  setFilterDraft({ ...filterDraft, gender: e.target.value })
                }
                options={[
                  { value: "all", label: "Tất cả" },
                  { value: "female", label: "Nữ" },
                  { value: "male", label: "Nam" },
                ]}
              />
              <Select
                label="Thể mày đay"
                value={filterDraft?.type ?? typeFilter}
                onChange={(e) =>
                  setFilterDraft({ ...filterDraft, type: e.target.value })
                }
                options={CLINICAL_TYPE_FILTER_OPTIONS}
              />
              <Select
                label="Mức độ UAS7"
                value={filterDraft?.uas ?? uasFilter}
                onChange={(e) =>
                  setFilterDraft({ ...filterDraft, uas: e.target.value })
                }
                options={[
                  { value: "all", label: "Tất cả mức độ" },
                  ...rxScoreBands.map((b) => ({
                    value: b.key,
                    label:
                      b.key === "unrecorded"
                        ? b.label
                        : `${b.label} (${b.rangeLabel})`,
                  })),
                ]}
              />
            </FilterPanel>
            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                onClick={() =>
                  change({ status: "", gender: "", type: "", uas: "" })
                }
              >
                Xóa bộ lọc
              </Button>
            )}
          </TableHeader>

          {/* Bảng danh sách */}
          {loading ? (
            <TableSkeleton rows={5} cols={7} />
          ) : filteredRecords.length === 0 ? (
            <div className="ds-card p-6">
              <EmptyState
                icon="document-text"
                title="Không tìm thấy hồ sơ bệnh án phù hợp"
                description="Thử thay đổi bộ lọc trạng thái hoặc xóa từ khóa tìm kiếm."
              />
            </div>
          ) : (
            <div>
              <div className="overflow-x-auto base-table-container">
                <table className="base-table w-full min-w-[980px]">
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap">Mã hồ sơ</th>
                      <th className="whitespace-nowrap">Bệnh nhân</th>
                      <th className="whitespace-nowrap">Số điện thoại</th>
                      <th className="whitespace-nowrap">Giới tính</th>
                      <th className="whitespace-nowrap">Thể mày đay</th>
                      <th className="whitespace-nowrap">UAS7 tuần</th>
                      <th className="whitespace-nowrap">Trạng thái</th>
                      <th className="text-right w-[68px] whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedRecords.map((r) => {
                      const cMeta = getClinicalTypeMeta(r.clinical_type || r.loai_benh_an);
                      const sMeta = getMedicalRecordStatusMeta(r.status, { doctor: true });
                      return (
                        <tr
                          key={r.medical_record_id}
                          onClick={() => handleSelectRecord(r.medical_record_id)}
                          className="hover:bg-[#F5F8FD] cursor-pointer ds-transition"
                        >
                          <td data-field="Mã hồ sơ" className="base-mono font-semibold text-sm text-[var(--dm-accent)] whitespace-nowrap">
                            <button className="font-semibold underline underline-offset-4 cursor-pointer min-h-11 inline-flex items-center" type="button"
                              aria-label={`Mở ${r.record_code}`}
                              onClick={event => { event.stopPropagation(); handleSelectRecord(r.medical_record_id); }}>
                              {r.record_code}
                            </button>
                          </td>
                          <td data-field="Bệnh nhân" className="font-semibold text-sm text-[var(--v2-ink)] whitespace-nowrap">
                            <TruncatedText text={r.patient_name} maxWidthClass="max-w-[190px]" />
                          </td>
                          <td data-field="Số điện thoại" className="text-sm text-[var(--v2-ink)] base-mono whitespace-nowrap">
                            {r.phone || "—"}
                          </td>
                          <td data-field="Giới tính" className="text-sm text-[var(--v2-ink)] whitespace-nowrap">
                            {["female", "nu", "nữ"].includes(String(r.raw_gender || r.gender || "").toLowerCase()) ? "Nữ" : ["male", "nam"].includes(String(r.raw_gender || r.gender || "").toLowerCase()) ? "Nam" : "—"}
                          </td>
                          <td data-field="Thể mày đay" className="whitespace-nowrap">
                            <StatusBadge variant={cMeta.variant} label={cMeta.label} />
                          </td>
                          <td data-field="UAS7 tuần" className="base-mono font-semibold text-sm text-[var(--v2-ink)] whitespace-nowrap">
                            {r.uas7_total !== undefined && r.uas7_total !== null
                              ? `${r.uas7_total} / 42`
                              : "—"}
                          </td>
                          <td data-field="Trạng thái" className="whitespace-nowrap">
                            <StatusBadge variant={sMeta.variant} label={sMeta.label} dot />
                          </td>
                          <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                            <TableActionMenu
                              title={`Thao tác hồ sơ ${r.record_code}`}
                              items={[
                                {
                                  label: "Khám và đơn thuốc",
                                  icon: "health",
                                  onClick: () => handleSelectRecord(r.medical_record_id),
                                },
                                {
                                  label: "Xét nghiệm cận lâm sàng",
                                  icon: "clipboard-text",
                                  onClick: () =>
                                    navigate(withSource(`/doctor/lab-requests?recordId=${r.medical_record_id}`)),
                                },
                                {
                                  label: "Đối chiếu ảnh tổn thương",
                                  icon: "camera",
                                  onClick: () =>
                                    navigate(withSource(`/doctor/lesions?recordId=${r.medical_record_id}`)),
                                },
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                totalItems={filteredRecords.length}
                pageSize={pageSize}
                currentPage={currentPage}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
              />
            </div>
          )}
          </div>
        </div>
      ) : (
        /* 2. MÀN HÌNH CHI TIẾT (KHI ĐÃ CHỌN HỒ SƠ) */
        <div className="mr-detail v2-record-detail clinical-view">
          <RecordTabs record={record} dirty={canEdit && (diagnosis !== saved.diagnosis ||
            doctorNotes !== saved.notes || (!rxSavedOnce && prescriptions.length > 0))} />
          <PrescriptionSummary
            record={record}
            age={computeAge(record.date_of_birth || record.dob)}
            uct={latestUct?.score_uct}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Chẩn đoán & Ghi chú lâm sàng (6 cols) */}
              <div className="lg:col-span-6 space-y-6">
                <div className="ds-card p-6 space-y-5">
                  <div className="pb-3 border-b border-[var(--base-border-opaque)]">
                    <h3 className="text-sm font-bold text-gray-900">
                      Chẩn đoán
                    </h3>
                  </div>

                  <div>
                    <span className="text-xs font-bold text-gray-700 block mb-1.5">
                      Thể mày đay
                    </span>
                    {(() => {
                      const typeMeta = getClinicalTypeMeta(record.clinical_type || record.loai_benh_an);
                      return (
                        <div className="ds-surface-informational px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <StatusBadge variant={typeMeta.variant} label={typeMeta.label} />
                          <span className="text-xs text-slate-600">
                            Cố định theo hồ sơ tiếp nhận
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    <label htmlFor="rx-diagnosis" className="text-xs font-bold text-gray-700 block mb-1">
                      Kết luận chẩn đoán *
                    </label>
                    <input
                      id="rx-diagnosis"
                      type="text"
                      value={diagnosis}
                      required
                      aria-invalid={missingDiagnosis}
                      aria-describedby={missingDiagnosis ? "diagnosis-error" : undefined}
                      onChange={(e) => {
                        setDiagnosis(e.target.value);
                        if (e.target.value.trim()) setMissingDiagnosis(false);
                      }}
                      disabled={!canEdit || savingRx || completing}
                      className="base-input text-sm font-semibold text-gray-900"
                      placeholder="Nhập chẩn đoán lâm sàng"
                    />
                    {missingDiagnosis && <p id="diagnosis-error" className="text-sm text-red-700" role="alert">Nhập kết luận chẩn đoán để tiếp tục.</p>}
                  </div>

                  <div>
                    <label htmlFor="rx-doctor-notes" className="text-xs font-bold text-gray-700 block mb-1">
                      Chỉ dẫn điều trị và ghi chú lâm sàng
                    </label>
                    <textarea
                      id="rx-doctor-notes"
                      rows={4}
                      value={doctorNotes}
                      onChange={(e) => setDoctorNotes(e.target.value)}
                      disabled={!canEdit || savingRx || completing}
                      className="base-textarea text-sm leading-relaxed"
                      placeholder="Nhập ghi chú chung cho bệnh án..."
                    />
                  </div>

                  <p className="text-xs text-[var(--base-content-secondary)]">Kết luận lưu cho cả đợt điều trị. Chốt bệnh án sẽ kết thúc cả đợt.</p>

                </div>
              </div>

              {/* Right Column: Đơn thuốc điện tử (6 cols) */}
              <div className="lg:col-span-6 space-y-6">
                <div className="ds-card p-6 space-y-4">
                  <div className="pb-3 border-b border-[var(--base-border-opaque)] flex items-center justify-between">
                    <h3 className="text-sm font-bold text-gray-900">
                      Đơn thuốc điện tử
                    </h3>
                    {canEdit && !rxSavedOnce && !savingRx && !completing && (
                      <button
                        type="button"
                        onClick={() => setShowAddDrug(true)}
                        className="base-btn base-btn-primary base-btn-sm text-xs cursor-pointer font-bold"
                      >
                        <Plus size={17} aria-hidden="true" />
                        <span>Thêm thuốc</span>
                      </button>
                    )}
                  </div>

                  {/* Danh mục thuốc */}
                  <div className="space-y-3">
                    {prescriptions.length === 0 && (
                      <div className="p-4 border border-dashed border-[var(--base-border-opaque)] rounded-lg text-center text-xs text-slate-500 italic">
                        Chưa có thuốc trong đơn.
                      </div>
                    )}
                    {prescriptions.map((p, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 border border-[var(--base-border-opaque)] bg-[var(--base-bg-surface-alt)] rounded-lg flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0 [overflow-wrap:anywhere]">
                          <div className="font-bold text-gray-900 flex flex-wrap items-center gap-2">
                            <span>
                              {idx + 1}. {p.drug_name}
                            </span>
                            <span className="base-mono text-[var(--base-brand-blue)] font-semibold">
                              ({p.quantity})
                            </span>
                          </div>
                          <div className="text-gray-700">Liều dùng: {p.dosage}</div>
                          <div className="text-xs text-gray-500 italic">{p.instructions}</div>
                        </div>
                        {canEdit && !rxSavedOnce && !savingRx && !completing && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDrug(idx)}
                            className="text-slate-500 hover:text-rose-600 cursor-pointer min-w-11 min-h-11 rounded-full" aria-label={`Xóa thuốc thứ ${idx + 1}`}
                            title="Xóa thuốc"
                          >
                            <Trash2 size={17} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {rxSavedOnce && <p role="status">Đã lưu đơn. Xem lại trong Lịch sử.</p>}
                  {/* Nút Lưu Đơn & Chốt Bệnh Án */}
                  {canEdit ? (
                    <div className="pt-4 border-t border-[var(--base-border-opaque)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        disabled={savingRx || completing || rxSavedOnce}
                        onClick={handleSavePrescription}
                        className="base-btn base-btn-secondary w-full py-2.5 font-bold justify-center cursor-pointer text-xs"
                      >
                        {savingRx ? (
                          <LoaderCircle size={17} className="v2-spinner" aria-hidden="true" />
                        ) : (
                          <Save size={17} aria-hidden="true" />
                        )}
                        <span>{savingRx ? "Đang lưu..." : prescriptions.length ? "Lưu đơn" : "Lưu kết luận"}</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingRx || completing}
                        onClick={() => {
                          if (!validateDiagnosis()) return;
                          setConfirmComplete(true);
                        }}
                        className="base-btn base-btn-primary w-full py-2.5 font-bold justify-center cursor-pointer text-xs"
                      >
                        {completing ? (
                          <LoaderCircle size={17} className="v2-spinner" aria-hidden="true" />
                        ) : (
                          <ShieldCheck size={17} aria-hidden="true" />
                        )}
                        <span>{completing ? "Đang chốt..." : "Chốt bệnh án"}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 text-xs text-slate-700 font-semibold text-center rounded-lg">
                      Chỉ bác sĩ phụ trách được chỉnh sửa khi hồ sơ đang điều trị. Xem đơn đã kê trong Lịch sử.
                    </div>
                  )}
                </div>
              </div>
            </div>
        </div>
      )}

      {/* Modal Thêm thuốc */}
      <Modal
        open={showAddDrug}
        onClose={() => setShowAddDrug(false)}
        title="Thêm thuốc"
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowAddDrug(false)}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              form="doctor-add-drug-form"
            >
              Thêm vào đơn
            </Button>
          </>
        }
      >
        <form id="doctor-add-drug-form" onSubmit={handleAddDrug} className="space-y-3">
          <div>
            <label htmlFor="rx-drug-name" className="text-xs font-bold text-gray-700 block mb-1">
              Tên biệt dược và hàm lượng *
            </label>
            <input
              id="rx-drug-name"
              type="text"
              value={newDrug.name}
              onChange={(e) => setNewDrug({ ...newDrug, name: e.target.value })}
              placeholder="VD: Levocetirizine 5mg (Xyzal)"
              className="base-input text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="rx-drug-dosage" className="text-xs font-bold text-gray-700 block mb-1">
              Liều lượng và thời điểm uống *
            </label>
            <input
              id="rx-drug-dosage"
              type="text"
              value={newDrug.dosage}
              onChange={(e) => setNewDrug({ ...newDrug, dosage: e.target.value })}
              placeholder="VD: Uống 1 viên vào buổi tối sau ăn"
              className="base-input text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="rx-drug-qty" className="text-xs font-bold text-gray-700 block mb-1">
              Thời gian / Số lượng cấp phát *
            </label>
            <input
              id="rx-drug-qty"
              type="text"
              value={newDrug.quantity}
              onChange={(e) => setNewDrug({ ...newDrug, quantity: e.target.value })}
              placeholder="VD: 14 ngày (30 viên)"
              className="base-input text-sm base-mono"
              required
            />
          </div>

          <div>
            <label htmlFor="rx-drug-note" className="text-xs font-bold text-gray-700 block mb-1">
              Ghi chú lâm sàng cho người bệnh
            </label>
            <input
              id="rx-drug-note"
              type="text"
              value={newDrug.instructions}
              onChange={(e) => setNewDrug({ ...newDrug, instructions: e.target.value })}
              placeholder="VD: Uống đều hàng ngày, không tự ý ngưng thuốc"
              className="base-input text-sm"
            />
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmComplete}
        onClose={() => setConfirmComplete(false)}
        onConfirm={async () => {
          setConfirmComplete(false);
          await handleCompleteRecord();
        }}
        title="Xác nhận chốt bệnh án"
        message={`Đóng ${record?.record_code} sẽ kết thúc cả đợt điều trị và dừng ghi UAS7.${prescriptions.length && !rxSavedOnce ? " Đơn thuốc sẽ được gửi trước khi đóng." : ""} Bạn muốn tiếp tục?`}
        confirmLabel="Chốt bệnh án"
        cancelLabel="Hủy"
        loading={completing}
      />
    </div>
  );
}
