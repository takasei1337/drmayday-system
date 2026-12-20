import { DiagnosisCard } from "./ClinicalSummary";
import "./clinical.css";
import { CircleCheck, Clock, LockKeyhole, Pencil, Plus, TriangleAlert } from "lucide-react";
import RecordTabs from "../../components/common/RecordTabs";
import LoadState from "../../components/common/LoadState";
import { returnPath, withSource } from "../../utils/navigation";
import { useList } from "../../hooks/useList";
import { getStoredUser } from "../../services/apiClient";
import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { doctorService, isForbiddenError, isNotFoundError } from "../../services";
import Pagination from "../../components/ui/Pagination";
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
  TableActionMenu,
} from "../../components/ui";
import { filterAndRankEndToEnd } from "../../utils/searchUtils";
import {
  CLINICAL_TYPE_FILTER_OPTIONS,
  normalizeClinicalType,
  normalizeGender,
} from "../../utils/filterUtils";

const LAB_CATALOG = [
  {
    code: "CONG_THUC_MAU",
    name: "Tổng phân tích tế bào máu ngoại vi (CTM)",
    category: "Huyết học",
    indication: "Đánh giá bạch cầu (WBC), bạch cầu ái toan (Eosinophil), Hb & tiểu cầu",
    turnaround: "30 phút",
  },
  {
    code: "CRP",
    name: "Định lượng Protein phản ứng C (hs-CRP)",
    category: "Sinh hóa",
    indication: "Đánh giá phản ứng viêm hệ thống, phân biệt viêm mạch mày đay",
    turnaround: "1 giờ",
  },
  {
    code: "IGE_TOAN_PHAN",
    name: "Định lượng IgE toàn phần huyết thanh",
    category: "Miễn dịch dị ứng",
    indication: "Xác định cơ địa dị ứng và phân tầng chỉ định sinh học",
    turnaround: "2 giờ",
  },
  {
    code: "TRYPTASE",
    name: "Định lượng Tryptase huyết thanh",
    category: "Miễn dịch dị ứng",
    indication: "Đánh giá hoạt hóa dưỡng bào khi nghi ngờ phản vệ hoặc hội chứng kích hoạt",
    turnaround: "2 giờ",
  },
  {
    code: "MAU_LANG",
    name: "Tốc độ máu lắng (VS / ESR)",
    category: "Huyết học",
    indication: "Tầm soát tình trạng viêm mạn tính phối hợp",
    turnaround: "1 giờ",
  },
  {
    code: "ANA_HEP2",
    name: "Kháng thể kháng nhân (ANA HEp-2)",
    category: "Tự miễn",
    indication: "Loại trừ bệnh lý mô liên kết và lupus ban đỏ hệ thống",
    turnaround: "4 giờ",
  },
  {
    code: "ANTI_TPO",
    name: "Kháng thể kháng Peroxidase tuyến giáp (Anti-TPO)",
    category: "Tự miễn",
    indication: "Tầm soát bệnh lý tuyến giáp tự miễn đi kèm mày đay mạn",
    turnaround: "4 giờ",
  },
  {
    code: "ASST",
    name: "Test huyết thanh tự thân trong da (ASST)",
    category: "Tự miễn",
    indication: "Sàng lọc mày đay mạn tự miễn qua tự kháng thể",
    turnaround: "30 phút",
  },
  {
    code: "BAT",
    name: "Xét nghiệm hoạt hóa bạch cầu ái kiềm (BAT)",
    category: "Miễn dịch chuyên sâu",
    indication: "Đánh giá đáp ứng phóng thích histamin trong mày đay mạn kháng trị",
    turnaround: "1 ngày",
  },
  {
    code: "IGE_KHANG_IL24",
    name: "Tự kháng thể IgE kháng IL-24",
    category: "Miễn dịch chuyên sâu",
    indication: "Xác định kiểu hình tự dị ứng Type I trong mày đay mạn tự phát",
    turnaround: "1 ngày",
  },
  {
    code: "IGE_KHANG_TPO",
    name: "Tự kháng thể IgE kháng TPO",
    category: "Miễn dịch chuyên sâu",
    indication: "Đánh giá cơ chế tự dị ứng liên quan tự kháng nguyên tuyến giáp",
    turnaround: "1 ngày",
  },
  {
    code: "CHUC_NANG_TUYEN_GIAP",
    name: "Bộ hormon chức năng tuyến giáp (TSH, FT4)",
    category: "Nội tiết",
    indication: "Kiểm tra suy giáp/cường giáp dưới lâm sàng ở ca mày đay mạn",
    turnaround: "2 giờ",
  },
  {
    code: "SIEU_AM_TUYEN_GIAP",
    name: "Siêu âm Doppler tuyến giáp",
    category: "Chẩn đoán hình ảnh",
    indication: "Đánh giá nhu mô tuyến giáp khi Anti-TPO hoặc TSH bất thường",
    turnaround: "30 phút",
  },
];

function expandLabRows(dbRows) {
  const displayRows = [];
  for (const row of dbRows) {
    const baseTime = row.thoi_diem_thuc_hien
      ? new Date(row.thoi_diem_thuc_hien).toLocaleString("vi-VN")
      : "Vừa cập nhật";
    const labId = row.ma_ket_qua_can_lam_sang;
    let pushedQuant = false;

    if (row.ige_toan_phan != null) {
      pushedQuant = true;
      const val = Number(row.ige_toan_phan);
      displayRows.push({
        key: `${labId}-ige`,
        labId,
        raw: row,
        test_name: "Định lượng IgE toàn phần huyết thanh",
        result_value: String(val),
        unit: "IU/mL",
        reference_range: "0 - 100",
        evaluation: val > 100 ? "Tăng cao" : "Bình thường",
        status: "completed",
        completed_at: baseTime,
        doctor_notes: row.can_lam_sang_khac_ghi_chu || "Định lượng miễn dịch huyết thanh",
      });
    }
    if (row.wbc != null || row.eo != null) {
      pushedQuant = true;
      const parts = [];
      if (row.wbc != null) parts.push(`WBC: ${row.wbc} G/L`);
      if (row.eo != null) parts.push(`Eo: ${row.eo} G/L`);
      displayRows.push({
        key: `${labId}-cbc`,
        labId,
        raw: row,
        test_name: "Tổng phân tích tế bào máu ngoại vi (WBC / Eosinophil)",
        result_value: parts.join(" • "),
        unit: "",
        reference_range: "WBC 4-10 | Eo <0.5",
        evaluation: Number(row.wbc || 7) > 10 ? "Tăng nhẹ" : "Bình thường",
        status: "completed",
        completed_at: baseTime,
        doctor_notes: row.can_lam_sang_khac_ghi_chu || "Công thức bạch cầu ngoại vi",
      });
    }
    if (row.crp != null) {
      pushedQuant = true;
      const val = Number(row.crp);
      displayRows.push({
        key: `${labId}-crp`,
        labId,
        raw: row,
        test_name: "Protein phản ứng C độ nhạy cao (hs-CRP)",
        result_value: String(val),
        unit: "mg/L",
        reference_range: "0 - 5.0",
        evaluation: val > 5 ? "Tăng cao" : "Bình thường",
        status: "completed",
        completed_at: baseTime,
        doctor_notes: row.can_lam_sang_khac_ghi_chu || "Theo dõi phản ứng viêm hệ thống",
      });
    }
    if (row.anti_tpo != null || row.tsh != null) {
      pushedQuant = true;
      const parts = [];
      if (row.anti_tpo != null) parts.push(`Anti-TPO: ${row.anti_tpo} IU/mL`);
      if (row.tsh != null) parts.push(`TSH: ${row.tsh} mIU/L`);
      displayRows.push({
        key: `${labId}-tpo`,
        labId,
        raw: row,
        test_name: "Kháng thể tự miễn tuyến giáp (Anti-TPO & TSH)",
        result_value: parts.join(" • "),
        unit: "",
        reference_range: "Anti-TPO < 34 IU/mL",
        evaluation: Number(row.anti_tpo || 0) > 34 ? "Bất thường" : "Bình thường",
        status: "completed",
        completed_at: baseTime,
        doctor_notes: row.can_lam_sang_khac_ghi_chu || "Tầm soát tuyến giáp tự miễn",
      });
    }

    if (!pushedQuant) {
      displayRows.push({
        key: `${labId}-order`,
        labId,
        raw: row,
        test_name: row.xet_nghiem_khac || `Phiếu cận lâm sàng #${labId}`,
        result_value: "Chờ nhập trị số",
        unit: "",
        reference_range: "Tiêu chuẩn BYT",
        evaluation: "Đang phân tích",
        status: "processing",
        completed_at: baseTime,
        doctor_notes: row.can_lam_sang_khac_ghi_chu || "Chỉ định cận lâm sàng",
      });
    }
  }
  return displayRows;
}

export default function DoctorLabRequests() {
  const navigate = useNavigate();
  const { params:searchParams, page:currentPage, limit:pageSize, setPage:setCurrentPage, setLimit:setPageSize, change } = useList();
  const from = returnPath(searchParams.get("from"), "doctor");
  const statusFilter = searchParams.get("status") || "all";
  const genderFilter = searchParams.get("gender") || "all";
  const typeFilter = searchParams.get("type") || "all";
  const diagnosisFilter = searchParams.get("diagnosis") || "all";
  const [filterDraft, setFilterDraft] = useState(null);
  const activeFilterCount =
    Number(statusFilter !== "all") +
    Number(genderFilter !== "all") +
    Number(typeFilter !== "all") +
    Number(diagnosisFilter !== "all");
  const searchQuery = searchParams.get("q") || "";
  const setSearchQuery = q => change({q},true);
  const [listError,setListError] = useState(null);
  const urlRecordId = searchParams.get("recordId");

  const [records, setRecords] = useState([]);
  const [directRecord, setDirectRecord] = useState(null);
  const [directLoading, setDirectLoading] = useState(Boolean(urlRecordId));
  const [directError, setDirectError] = useState(null);
  const [selectedRecordId, setSelectedRecordId] = useState(urlRecordId || null);

  const [activeTab, setActiveTab] = useState("results"); // 'results' | 'create'
  const [labError,setLabError] = useState("");
  const [order,setOrder] = useState(null);
  const [ordering,setOrdering] = useState(false);
  const [dbLabRows, setDbLabRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedTests, setSelectedTests] = useState([]);
  const [priority, setPriority] = useState("routine");
  const [labNotes, setLabNotes] = useState("");

  // Modal nhập kết quả định lượng (PATCH /doctor/lab-results/:labId)
  const [editingLab, setEditingLab] = useState(null);
  const [quantForm, setQuantForm] = useState({
    ige_toan_phan: "",
    wbc: "",
    crp: "",
    eo: "",
    anti_tpo: "",
    tsh: "",
    can_lam_sang_khac_ghi_chu: "",
  });

  const loadDirectRecord = useCallback(async (targetId, queueList = [], signal = null) => {
    if (!targetId) {
      setDirectRecord(null);
      setDirectError(null);
      setDirectLoading(false);
      return;
    }
    setDirectLoading(true);
    setDirectError(null);
    const matched = queueList.find((r) => String(r.medical_record_id) === String(targetId)) || null;
    try {
      const hydrated = await doctorService.getHydratedRecordById(targetId, matched, {
        silent: true,
        signal,
      });
      if (signal?.aborted) return;
      setDirectRecord(hydrated);
    } catch (err) {
      if (err?.code === "ERR_CANCELED" || signal?.aborted) return;
      setDirectRecord(null);
      if (isNotFoundError(err)) {
        setDirectError({
          kind: "not_found",
          message: err.message || `Không tìm thấy hồ sơ bệnh án #${targetId}.`,
        });
      } else if (isForbiddenError(err)) {
        setDirectError({
          kind: "forbidden",
          message: err.message || "Bạn không có quyền truy cập hồ sơ bệnh án này.",
        });
      } else {
        setDirectError({
          kind: "error",
          message: err.message || "Không thể tải chi tiết hồ sơ bệnh án.",
        });
      }
    } finally {
      if (!signal?.aborted) setDirectLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function init() {
      setLoading(true);
      try {
        const list = await doctorService.getQueue(
          { status: "all", include_completed: "true" },
          { signal: controller.signal }
        );
        if (!mounted || controller.signal.aborted) return;
        setRecords(list);
        if (urlRecordId) {
          setSelectedRecordId(String(urlRecordId));
          await loadDirectRecord(urlRecordId, list, controller.signal);
        } else {
          setSelectedRecordId(null);
          setDirectRecord(null);
          setDirectError(null);
          setDirectLoading(false);
        }
      } catch (error) {
        if (mounted && !controller.signal.aborted && !urlRecordId) setListError(error);
        if (mounted && !controller.signal.aborted && urlRecordId) {
          await loadDirectRecord(urlRecordId, [], controller.signal);
        }
      } finally {
        if (mounted && !controller.signal.aborted) setLoading(false);
      }
    }

    init();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [urlRecordId, loadDirectRecord]);

  const loadLabResults = useCallback(async (recId) => {
    if (!recId) return;
    try {
      const list = await doctorService.getLabResults(recId, { silent: true });
      setLabError("");
      setDbLabRows(list);
    } catch {
      setLabError("Không tải được kết quả xét nghiệm.");
      setDbLabRows([]);
    }
  }, []);

  useEffect(() => {
    if (selectedRecordId) {
      sessionStorage.setItem("activeDoctorRecordId", String(selectedRecordId));
      loadLabResults(selectedRecordId);
    }
  }, [selectedRecordId, loadLabResults]);

  const handleSelectRecord = id => navigate(withSource(window.location.pathname + "?recordId=" + id));
  const handleBackToList = () => navigate(from);

  const queueMatch = selectedRecordId
    ? records.find((r) => String(r.medical_record_id) === String(selectedRecordId)) || null
    : null;
  const currentRecord =
    directRecord && (!selectedRecordId || String(directRecord.medical_record_id) === String(selectedRecordId))
      ? { ...(queueMatch || {}), ...directRecord }
      : null;
  const canEdit = directRecord?.status === "in_progress" && Boolean(directRecord.assigned_doctor_id)
    && Number(directRecord.assigned_doctor_id) === Number(getStoredUser().user_id);

  const handleToggleTest = (code) => {
    if (selectedTests.includes(code)) {
      setSelectedTests(selectedTests.filter((c) => c !== code));
    } else {
      setSelectedTests([...selectedTests, code]);
    }
  };

  const handleCreateLabRequest = async (e) => {
    e.preventDefault();
    if (!currentRecord) return;
    if (selectedTests.length === 0) {
      toast.error("Vui lòng chọn ít nhất một xét nghiệm cận lâm sàng");
      return;
    }

    if (!canEdit || ordering) return;
    setOrdering(true);
    try {
      await doctorService.checkOwnership(currentRecord.medical_record_id);
      const created = await doctorService.createLabOrder(currentRecord.medical_record_id, {
        tests: selectedTests, priority, note: labNotes.trim(),
      });
      if (!created?.id) throw new Error("Thiếu mã chỉ định. Kiểm tra trước khi gửi lại.");
      setOrder(created);
      setSelectedTests([]);
      setPriority("routine");
      setLabNotes("");
      setActiveTab("results");
      await loadLabResults(currentRecord.medical_record_id);
    } catch (error) { toast.error(error.message); } finally { setOrdering(false); }
  };

  const openQuantModal = (rawRow) => {
    setEditingLab(rawRow);
    setQuantForm({
      ige_toan_phan: rawRow.ige_toan_phan ?? "",
      wbc: rawRow.wbc ?? "",
      crp: rawRow.crp ?? "",
      eo: rawRow.eo ?? "",
      anti_tpo: rawRow.anti_tpo ?? "",
      tsh: rawRow.tsh ?? "",
      can_lam_sang_khac_ghi_chu: rawRow.can_lam_sang_khac_ghi_chu ?? "",
    });
  };

  const handleSaveQuant = async (e) => {
    e.preventDefault();
    if (!editingLab || !canEdit) return;
    try {
      await doctorService.checkOwnership(currentRecord.medical_record_id);
      const payload = {
        can_lam_sang_khac_ghi_chu: quantForm.can_lam_sang_khac_ghi_chu,
      };
      if (quantForm.ige_toan_phan !== "") payload.ige_toan_phan = Number(quantForm.ige_toan_phan);
      if (quantForm.wbc !== "") payload.wbc = Number(quantForm.wbc);
      if (quantForm.crp !== "") payload.crp = Number(quantForm.crp);
      if (quantForm.eo !== "") payload.eo = Number(quantForm.eo);
      if (quantForm.anti_tpo !== "") payload.anti_tpo = Number(quantForm.anti_tpo);
      if (quantForm.tsh !== "") payload.tsh = Number(quantForm.tsh);
      await doctorService.updateLabResult(editingLab.ma_ket_qua_can_lam_sang, payload);
      toast.success("Đã cập nhật chỉ số xét nghiệm cận lâm sàng!");
      setEditingLab(null);
      await loadLabResults(selectedRecordId);
    } catch {
      // Handled by interceptor
    }
  };

  const displayResults = expandLabRows(dbLabRows);

  const statusScoped = records.filter(
    (r) =>
      (statusFilter === "all" || r.status === statusFilter) &&
      (genderFilter === "all" ||
        normalizeGender(r.raw_gender || r.gender) === genderFilter) &&
      (typeFilter === "all" ||
        normalizeClinicalType(r.clinical_type || r.loai_benh_an) ===
          typeFilter) &&
      (diagnosisFilter === "all" ||
        (diagnosisFilter === "has"
          ? Boolean(String(r.diagnosis || "").trim())
          : !String(r.diagnosis || "").trim())),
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
  if (urlRecordId && directLoading && !currentRecord) {
    return <DetailSkeleton />;
  }

  if (urlRecordId && directError && !currentRecord) {
    return (
      <div className="ds-card p-8 text-center space-y-4 max-w-xl mx-auto">
        <TriangleAlert size={24} aria-hidden="true" />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-gray-900">
            {directError.kind === "not_found"
              ? "Không tìm thấy hồ sơ bệnh án"
              : directError.kind === "forbidden"
              ? "Không có quyền truy cập hồ sơ"
              : "Lỗi tải hồ sơ bệnh án"}
          </h2>
          <p className="text-xs text-gray-600">{directError.message}</p>
        </div>
        <div className="flex items-center justify-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleBackToList}>
            Quay lại danh sách
          </Button>
          {directError.kind === "error" && (
            <Button variant="primary" size="sm" onClick={() => loadDirectRecord(urlRecordId, records)}>
              Thử lại
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 1. KHI CHƯA CHỌN BỆNH NHÂN: HIỂN THỊ DANH SÁCH BỆNH ÁN CẦN XÉT NGHIỆM */}
      {!currentRecord ? (
        <div className="space-y-6">
          <div className="base-hero">
            <div className="base-hero-content">
              <div>
                <h1 className="base-hero-title">Xét nghiệm</h1>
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
              historyScope="doctor_labs"
              placeholder="Mã hồ sơ, tên, SĐT"
              ariaLabel="Tìm hồ sơ cận lâm sàng"
            />
            <FilterPanel
              open={Boolean(filterDraft)}
              activeCount={activeFilterCount}
              onOpen={() =>
                setFilterDraft({
                  status: statusFilter,
                  gender: genderFilter,
                  type: typeFilter,
                  diagnosis: diagnosisFilter,
                })
              }
              onCancel={() => setFilterDraft(null)}
              onReset={() =>
                setFilterDraft({
                  status: "all",
                  gender: "all",
                  type: "all",
                  diagnosis: "all",
                })
              }
              onApply={() => {
                change({
                  status: filterDraft.status === "all" ? "" : filterDraft.status,
                  gender: filterDraft.gender === "all" ? "" : filterDraft.gender,
                  type: filterDraft.type === "all" ? "" : filterDraft.type,
                  diagnosis:
                    filterDraft.diagnosis === "all"
                      ? ""
                      : filterDraft.diagnosis,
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
                label="Chẩn đoán sơ bộ"
                value={filterDraft?.diagnosis ?? diagnosisFilter}
                onChange={(e) =>
                  setFilterDraft({ ...filterDraft, diagnosis: e.target.value })
                }
                options={[
                  { value: "all", label: "Tất cả" },
                  { value: "has", label: "Đã có chẩn đoán" },
                  { value: "empty", label: "Chưa có chẩn đoán" },
                ]}
              />
            </FilterPanel>
            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                onClick={() =>
                  change({ status: "", gender: "", type: "", diagnosis: "" })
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
                <table className="base-table w-full min-w-[1040px]">
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap">Mã hồ sơ</th>
                      <th className="whitespace-nowrap">Bệnh nhân</th>
                      <th className="whitespace-nowrap">Số điện thoại</th>
                      <th className="whitespace-nowrap">Giới tính</th>
                      <th className="whitespace-nowrap">Chẩn đoán sơ bộ</th>
                      <th className="whitespace-nowrap">Thể mày đay</th>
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
                            <TruncatedText text={r.patient_name} maxWidthClass="max-w-[180px]" />
                          </td>
                          <td data-field="Số điện thoại" className="text-sm text-[var(--v2-ink)] base-mono whitespace-nowrap">
                            {r.phone || "—"}
                          </td>
                          <td data-field="Giới tính" className="text-sm text-[var(--v2-ink)] whitespace-nowrap">
                            {["female", "nu", "nữ"].includes(String(r.raw_gender || r.gender || "").toLowerCase()) ? "Nữ" : ["male", "nam"].includes(String(r.raw_gender || r.gender || "").toLowerCase()) ? "Nam" : "—"}
                          </td>
                          <td data-field="Chẩn đoán sơ bộ" className="text-sm text-[var(--v2-ink)] whitespace-nowrap">
                            <TruncatedText
                              text={r.diagnosis || "Chưa có chẩn đoán sơ bộ"}
                              maxWidthClass="max-w-[220px]"
                            />
                          </td>
                          <td data-field="Thể mày đay" className="whitespace-nowrap">
                            <StatusBadge variant={cMeta.variant} label={cMeta.label} />
                          </td>
                          <td data-field="Trạng thái" className="whitespace-nowrap">
                            <StatusBadge variant={sMeta.variant} label={sMeta.label} dot />
                          </td>
                          <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                            <TableActionMenu
                              title={`Thao tác hồ sơ ${r.record_code}`}
                              items={[
                                {
                                  label: "Xét nghiệm",
                                  icon: "clipboard-text",
                                  onClick: () => handleSelectRecord(r.medical_record_id),
                                },
                                {
                                  label: "Khám và đơn thuốc",
                                  icon: "health",
                                  onClick: () =>
                                    navigate(withSource(`/doctor/prescriptions?recordId=${r.medical_record_id}`)),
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
        /* 2. KHI ĐÃ CHỌN BỆNH NHÂN: HIỂN THỊ CHI TIẾT XÉT NGHIỆM */
        <div className="mr-detail v2-record-detail clinical-view">
          <RecordTabs record={currentRecord} dirty={Boolean(selectedTests.length || labNotes.trim() || priority !== "routine")} />
          <DiagnosisCard diagnosis={currentRecord.diagnosis} />

          {order && (
            <p role="status" className="ds-card p-4">
              Đã gửi chỉ định xét nghiệm.
              {order.items?.length > 0 && ` ${order.items.map(item => item.test_name).join(", ")}.`}
            </p>
          )}
          {/* Tab 1: Kết Quả Xét Nghiệm */}
          {labError && <button role="alert" onClick={() => loadLabResults(selectedRecordId)}>{labError} Thử lại</button>}
          {activeTab === "results" && !labError && (
            <div className="space-y-4">
              <div className="mr-row">
                <h2 className="text-sm font-bold text-gray-900">Kết quả xét nghiệm</h2>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("create")}
                    className="base-btn base-btn-primary base-btn-sm text-xs cursor-pointer"
                  >
                    <Plus size={17} aria-hidden="true" />
                    <span>Tạo chỉ định</span>
                  </button>
                )}
              </div>

          {loading ? (
            <TableSkeleton rows={4} cols={7} />
          ) : displayResults.length === 0 ? (
            <div className="ds-card p-6">
              <EmptyState
                icon="clipboard-text"
                title="Chưa có kết quả xét nghiệm"
                description="Các chỉ định đang chờ kết quả chưa xuất hiện trong danh sách này."
              />
            </div>
          ) : (
            <div className="ds-card overflow-hidden">
              <div className="overflow-x-auto base-table-container">
                <table className="base-table clinical-results w-full min-w-[960px]">
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap">Mã phiếu</th>
                      <th className="whitespace-nowrap">Tên xét nghiệm</th>
                      <th className="whitespace-nowrap">Kết quả</th>
                      <th className="whitespace-nowrap">Trị số tham chiếu</th>
                      <th className="whitespace-nowrap">Đánh giá</th>
                      <th className="whitespace-nowrap">Trạng thái</th>
                      <th className="whitespace-nowrap">Thời gian</th>
                      <th className="text-right w-[68px] whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayResults.map((item) => (
                      <tr key={item.key}>
                        <td data-field="Mã phiếu" className="whitespace-nowrap">
                          <span className="base-mono text-sm text-[var(--dm-accent)] font-semibold">LAB-#{item.labId}</span>
                        </td>
                        <td data-field="Tên xét nghiệm" className="whitespace-nowrap font-semibold text-[var(--v2-ink)] text-sm">
                          <TruncatedText
                            text={item.test_name}
                            maxWidthClass="max-w-[240px]"
                            className="clinical-test"
                          />
                        </td>
                        <td data-field="Kết quả" className="whitespace-nowrap">
                          <span className="base-mono font-bold text-sm text-[var(--v2-ink)]">
                            {item.result_value}
                          </span>
                          {item.unit && <span className="text-xs text-[var(--v2-muted)] ml-1">{item.unit}</span>}
                        </td>
                        <td data-field="Trị số tham chiếu" className="text-sm text-[var(--v2-muted)] base-mono whitespace-nowrap">
                          <TruncatedText
                            text={item.reference_range}
                            maxWidthClass="max-w-[160px]"
                          />
                        </td>
                        <td data-field="Đánh giá" className="whitespace-nowrap">
                          <span
                            className={`base-tag font-bold text-xs ${
                              item.evaluation === "Tăng cao" || item.evaluation === "Bất thường"
                                ? "base-tag-negative"
                                : item.evaluation === "Tăng nhẹ"
                                ? "base-tag-warning"
                                : item.evaluation === "Bình thường"
                                ? "base-tag-positive"
                                : "base-tag-info"
                            }`}
                          >
                            {item.evaluation}
                          </span>
                        </td>
                        <td data-field="Trạng thái" className="whitespace-nowrap">
                          {item.status === "completed" ? (
                            <StatusBadge variant="completed" label="Đã có kết quả" dot />
                          ) : (
                            <StatusBadge variant="pending" label="Chờ nhập trị số" dot />
                          )}
                        </td>
                        <td data-field="Thời gian" className="text-sm text-[var(--v2-muted)] base-mono whitespace-nowrap">{item.completed_at}</td>
                        <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => openQuantModal(item.raw)}
                              title="Nhập kết quả xét nghiệm"
                              aria-label={`Nhập kết quả xét nghiệm ${item.test_name}`}
                              className="base-btn base-btn-secondary base-btn-sm base-btn-icon-only cursor-pointer"
                            >
                              <Pencil size={17} aria-hidden="true" />
                            </button>
                          ) : (
                            <span
                              title="Hồ sơ đã khóa chỉnh sửa"
                              aria-label="Hồ sơ đã khóa chỉnh sửa"
                              className="inline-flex items-center justify-center w-8 h-8 text-slate-600"
                            >
                              <LockKeyhole size={17} aria-hidden="true" />
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Tạo Chỉ Định Mới */}
      {activeTab === "create" && canEdit && currentRecord && (
        <form onSubmit={handleCreateLabRequest} className="ds-card p-6 space-y-6">
          <div className="pb-4 border-b border-[var(--base-border-opaque)] flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-bold text-gray-900">Chỉ định xét nghiệm</h2>
              <span className="base-tag base-tag-info base-mono text-xs font-bold">
                {selectedTests.length} đã chọn
              </span>
              {selectedTests.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedTests([])}
                  className="text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  Bỏ chọn
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-gray-700">Mức độ ưu tiên</span>
              <button
                type="button"
                aria-pressed={priority === "routine"} onClick={() => setPriority("routine")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition ${
                  priority === "routine"
                    ? "bg-[var(--base-brand-navy)] text-white border-[var(--base-brand-navy)]"
                    : "bg-white text-gray-600 border-[var(--base-border-opaque)]"
                }`}
              >
                Thường quy
              </button>
              <button
                type="button"
                aria-pressed={priority === "urgent"} onClick={() => setPriority("urgent")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition ${
                  priority === "urgent"
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-white text-gray-600 border-[var(--base-border-opaque)]"
                }`}
              >
                Khẩn cấp
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {LAB_CATALOG.map((test) => {
              const isSelected = selectedTests.includes(test.code);
              return (
                <label
                  key={test.code}
                  className={`block p-4 border rounded-lg cursor-pointer transition-all ${
                    isSelected
                      ? "border-[var(--base-brand-blue)] bg-[var(--dm-soft)]"
                      : "border-[var(--base-border-opaque)] hover:bg-gray-50"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-[1_1_220px] items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => handleToggleTest(test.code)}
                        className="mt-1 h-4 w-4 shrink-0 rounded text-[var(--base-brand-blue)] cursor-pointer"
                      />
                      <div>
                        <div className="text-xs font-bold text-gray-900 leading-snug">{test.name}</div>
                        <span className="base-tag text-xs base-mono mt-1 bg-gray-100 text-gray-600">
                          {test.category}
                        </span>
                        <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">{test.indication}</p>
                      </div>
                    </div>
                    <span className="text-xs base-mono text-slate-500 shrink-0 flex items-center gap-1">
                      <Clock size={17} aria-hidden="true" />
                      {test.turnaround}
                    </span>
                  </div>
                </label>
              );
            })}
          </div>

          <div>
            <label htmlFor="lab-notes" className="text-xs font-bold text-gray-700 block mb-1">
              Ghi chú lâm sàng cho phòng xét nghiệm
            </label>
            <textarea id="lab-notes"
              rows={3}
              value={labNotes}
              onChange={(e) => setLabNotes(e.target.value)}
              placeholder="Ví dụ: Bệnh nhân có tiền sử phù mạch mi mắt, sẩn ngứa bùng phát tái diễn..."
              className="base-textarea w-full text-sm p-3 border border-[var(--base-border-opaque)] bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-3 items-center justify-between pt-4 border-t border-[var(--base-border-opaque)]">
            <span className="text-xs text-gray-500">
              Đã chọn: <strong className="text-gray-900">{selectedTests.length}</strong> xét nghiệm
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveTab("results")}
                className="base-btn base-btn-secondary base-btn-compact text-xs cursor-pointer"
              >
                Xem kết quả
              </button>
              <button
                type="submit" disabled={ordering || !selectedTests.length}
                className="base-btn base-btn-primary base-btn-compact text-xs cursor-pointer flex items-center gap-2 font-bold"
              >
                <CircleCheck size={17} aria-hidden="true" />
                <span>Gửi chỉ định</span>
              </button>
            </div>
          </div>
        </form>
      )}
        </div>
      )}

      {/* Modal cập nhật trị số định lượng */}
      <Modal
        open={Boolean(editingLab)}
        onClose={() => setEditingLab(null)}
        title={`Cập nhật kết quả xét nghiệm (LAB-#${editingLab?.ma_ket_qua_can_lam_sang || ""})`}
        size="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setEditingLab(null)}>
              Hủy
            </Button>
            <Button variant="primary" size="sm" type="submit" form="doctor-quant-lab-form">
              Lưu kết quả
            </Button>
          </>
        }
      >
        <form id="doctor-quant-lab-form" onSubmit={handleSaveQuant} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="lab-ige" className="text-xs font-bold text-gray-700 block mb-1">
                IgE toàn phần (IU/mL)
              </label>
              <input
                id="lab-ige"
                type="number"
                inputMode="decimal"
                step="0.1"
                value={quantForm.ige_toan_phan}
                onChange={(e) => setQuantForm({ ...quantForm, ige_toan_phan: e.target.value })}
                placeholder="VD: 348.5"
                className="base-input text-sm base-mono"
              />
            </div>
            <div>
              <label htmlFor="lab-wbc" className="text-xs font-bold text-gray-700 block mb-1">
                WBC (G/L)
              </label>
              <input
                id="lab-wbc"
                type="number"
                inputMode="decimal"
                step="0.1"
                value={quantForm.wbc}
                onChange={(e) => setQuantForm({ ...quantForm, wbc: e.target.value })}
                placeholder="VD: 8.4"
                className="base-input text-sm base-mono"
              />
            </div>
            <div>
              <label htmlFor="lab-eo" className="text-xs font-bold text-gray-700 block mb-1">
                Bạch cầu ái toan — EO (G/L)
              </label>
              <input
                id="lab-eo"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={quantForm.eo}
                onChange={(e) => setQuantForm({ ...quantForm, eo: e.target.value })}
                placeholder="VD: 0.35"
                className="base-input text-sm base-mono"
              />
            </div>
            <div>
              <label htmlFor="lab-crp" className="text-xs font-bold text-gray-700 block mb-1">
                hs-CRP (mg/L)
              </label>
              <input
                id="lab-crp"
                type="number"
                inputMode="decimal"
                step="0.1"
                value={quantForm.crp}
                onChange={(e) => setQuantForm({ ...quantForm, crp: e.target.value })}
                placeholder="VD: 3.2"
                className="base-input text-sm base-mono"
              />
            </div>
            <div>
              <label htmlFor="lab-tpo" className="text-xs font-bold text-gray-700 block mb-1">
                Anti-TPO (IU/mL)
              </label>
              <input
                id="lab-tpo"
                type="number"
                inputMode="decimal"
                step="0.1"
                value={quantForm.anti_tpo}
                onChange={(e) => setQuantForm({ ...quantForm, anti_tpo: e.target.value })}
                placeholder="VD: 38.5"
                className="base-input text-sm base-mono"
              />
            </div>
            <div>
              <label htmlFor="lab-tsh" className="text-xs font-bold text-gray-700 block mb-1">
                TSH tuyến giáp (mIU/L)
              </label>
              <input
                id="lab-tsh"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={quantForm.tsh}
                onChange={(e) => setQuantForm({ ...quantForm, tsh: e.target.value })}
                placeholder="VD: 2.15"
                className="base-input text-sm base-mono"
              />
            </div>
          </div>
          <div>
            <label htmlFor="lab-note" className="text-xs font-bold text-gray-700 block mb-1">
              Nhận định cận lâm sàng
            </label>
            <textarea
              id="lab-note"
              rows={2}
              value={quantForm.can_lam_sang_khac_ghi_chu}
              onChange={(e) => setQuantForm({ ...quantForm, can_lam_sang_khac_ghi_chu: e.target.value })}
              className="base-textarea text-sm"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
