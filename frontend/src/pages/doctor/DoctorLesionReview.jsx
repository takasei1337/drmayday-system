import "./clinical.css";
import { ImageOff, PencilLine, TriangleAlert } from "lucide-react";
import RecordTabs from "../../components/common/RecordTabs";
import LoadState from "../../components/common/LoadState";
import { returnPath, withSource } from "../../utils/navigation";
import { useList } from "../../hooks/useList";
import { getStoredUser } from "../../services/apiClient";
import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import Pagination from "../../components/ui/Pagination";
import {
  doctorService,
  isForbiddenError,
  isNotFoundError,
} from "../../services";
import {
  FilterPanel,
  Select,
  TableHeader,
  Button,
  StatusBadge,
  getMedicalRecordStatusMeta,
  getClinicalTypeMeta,
  ExpandableSearchForm,
  Tooltip,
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

const MILESTONE_META = {
  start: {
    label: "1. Khởi phát",
    tag: "base-tag-warning",
  },
  peak: {
    label: "2. Đỉnh điểm",
    tag: "base-tag-negative",
  },
  resolved: {
    label: "3. Thuyên giảm",
    tag: "base-tag-positive",
  },
};

export default function DoctorLesionReview() {
  const navigate = useNavigate();
  const { params:searchParams, page:currentPage, limit:pageSize, setPage:setCurrentPage, setLimit:setPageSize, change } = useList();
  const from = returnPath(searchParams.get("from"), "doctor");
  const statusFilter = searchParams.get("status") || "all";
  const genderFilter = searchParams.get("gender") || "all";
  const typeFilter = searchParams.get("type") || "all";
  const [filterDraft, setFilterDraft] = useState(null);
  const activeFilterCount =
    Number(statusFilter !== "all") +
    Number(genderFilter !== "all") +
    Number(typeFilter !== "all");
  const searchQuery = searchParams.get("q") || "";
  const setSearchQuery = q => change({q},true);
  const [listError,setListError] = useState(null);
  const urlRecordId = searchParams.get("recordId");

  const [records, setRecords] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [directRecord, setDirectRecord] = useState(null);
  const [directLoading, setDirectLoading] = useState(Boolean(urlRecordId));
  const [directError, setDirectError] = useState(null);
  const [selectedRecordId, setSelectedRecordId] = useState(urlRecordId || null);

  const [photoError,setPhotoError] = useState(false);
  const [photos, setPhotos] = useState([]);
  const [runningAiId, setRunningAiId] = useState(null);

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
      setListLoading(true);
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
        if (mounted && !controller.signal.aborted) {
          setListLoading(false);
        }
      }
    }

    init();
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [urlRecordId, loadDirectRecord]);

  const loadLesions = useCallback(async (recId) => {
    if (!recId) return;
    try {
      const episodes = await doctorService.getLesionImages(recId, { silent: true });
      const flat = [];
      for (const ep of episodes) {
        if (ep.medical_record_id != null && String(ep.medical_record_id) !== String(recId)) continue;
        for (const loc of ep.locations || []) {
          for (const p of loc.photos || []) {
            flat.push({
              ...p,
              episode_name: ep.name,
              body_part: loc.body_part,
            });
          }
        }
        for (const p of ep.photos || []) {
          flat.push({
            ...p,
            episode_name: ep.name,
            body_part: "Toàn thân",
          });
        }
      }
      setPhotoError(false);
      setPhotos([...new Map(flat.map(p => [p.photo_id,p])).values()].sort((a,b) => String(b.taken_at).localeCompare(String(a.taken_at))));
    } catch {
      setPhotoError(true);
      setPhotos([]);
    }
  }, []);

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

  useEffect(() => {
    if (selectedRecordId) {
      loadLesions(selectedRecordId);
    }
  }, [selectedRecordId, loadLesions]);

  const handleRunAi = async (photoId) => {
    if (!canEdit) return toast.error("Chỉ bác sĩ phụ trách được phân tích ảnh.");
    setRunningAiId(photoId);
    try {
      const aiData = await doctorService.analyzeLesionPhotoAi(photoId);
      const countText =
        aiData?.hives_count !== undefined && aiData?.hives_count !== null
          ? `${aiData.hives_count} nốt sẩn`
          : "Đã cập nhật";
      const auasText =
        aiData?.auas_score !== undefined && aiData?.auas_score !== null
          ? ` • AUAS: ${aiData.auas_score}`
          : "";
      toast.success(`AI phân tích thành công: ${countText}${auasText}`);
      if (selectedRecordId) await loadLesions(selectedRecordId);
    } catch (err) {
      toast.error(err?.message || "Không thể chạy phân tích AI cho ảnh tổn thương này");
    } finally {
      setRunningAiId(null);
    }
  };

  const orderedMilestones = ["start", "peak", "resolved"];
  const stageCards = orderedMilestones.map((ms) => {
    const meta = MILESTONE_META[ms];
    const found = photos.find(
      (p) => p.milestone === ms || (ms === "resolved" && (p.milestone === "normal" || p.milestone === "fading"))
    );
    return {
      milestone: ms,
      meta,
      photo: found || null,
    };
  });

  const capturedCount = stageCards.filter((s) => s.photo !== null).length;

  const statusScoped = records.filter(
    (r) =>
      (statusFilter === "all" || r.status === statusFilter) &&
      (genderFilter === "all" ||
        normalizeGender(r.raw_gender || r.gender) === genderFilter) &&
      (typeFilter === "all" ||
        normalizeClinicalType(r.clinical_type || r.loai_benh_an) === typeFilter),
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



  if (photoError && currentRecord) return <div className="mr-detail v2-record-detail clinical-view"><RecordTabs record={currentRecord} /><button className="base-btn base-btn-secondary base-btn-md min-h-[44px] max-w-full !whitespace-normal" onClick={() => loadLesions(selectedRecordId)}>Không tải được ảnh. Thử lại</button></div>;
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
      {/* 1. KHI CHƯA CHỌN BỆNH NHÂN: HIỂN THỊ DANH SÁCH BỆNH ÁN CÓ ẢNH */}
      {!currentRecord ? (
        <div className="space-y-6">
          <div className="base-hero">
            <div className="base-hero-content">
              <div>
                <h1 className="base-hero-title">Ảnh tổn thương</h1>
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
              historyScope="doctor_lesions"
              placeholder="Mã hồ sơ, tên, SĐT"
              ariaLabel="Tìm hồ sơ tư liệu ảnh tổn thương"
            />
            <FilterPanel
              open={Boolean(filterDraft)}
              activeCount={activeFilterCount}
              onOpen={() =>
                setFilterDraft({
                  status: statusFilter,
                  gender: genderFilter,
                  type: typeFilter,
                })
              }
              onCancel={() => setFilterDraft(null)}
              onReset={() =>
                setFilterDraft({
                  status: "all",
                  gender: "all",
                  type: "all",
                })
              }
              onApply={() => {
                change({
                  status: filterDraft.status === "all" ? "" : filterDraft.status,
                  gender: filterDraft.gender === "all" ? "" : filterDraft.gender,
                  type: filterDraft.type === "all" ? "" : filterDraft.type,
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
            </FilterPanel>
            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                onClick={() => change({ status: "", gender: "", type: "" })}
              >
                Xóa bộ lọc
              </Button>
            )}
          </TableHeader>

          {/* Bảng danh sách */}
          {listLoading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : filteredRecords.length === 0 ? (
            <div className="ds-card p-6">
              <EmptyState
                icon="camera"
                title="Không tìm thấy hồ sơ bệnh án phù hợp"
                description="Thử thay đổi bộ lọc trạng thái hoặc xóa từ khóa tìm kiếm."
              />
            </div>
          ) : (
            <div>
              <div className="overflow-x-auto base-table-container">
                <table className="base-table w-full min-w-[920px]">
                  <thead>
                    <tr>
                      <th className="whitespace-nowrap">Mã hồ sơ</th>
                      <th className="whitespace-nowrap">Bệnh nhân</th>
                      <th className="whitespace-nowrap">Số điện thoại</th>
                      <th className="whitespace-nowrap">Giới tính</th>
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
                          <td data-field="Trạng thái" className="whitespace-nowrap">
                            <StatusBadge variant={sMeta.variant} label={sMeta.label} dot />
                          </td>
                          <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                            <TableActionMenu
                              title={`Thao tác hồ sơ ${r.record_code}`}
                              items={[
                                {
                                  label: "Đối chiếu ảnh tổn thương",
                                  icon: "camera",
                                  onClick: () => handleSelectRecord(r.medical_record_id),
                                },
                                {
                                  label: "Khám và đơn thuốc",
                                  icon: "health",
                                  onClick: () =>
                                    navigate(withSource(`/doctor/prescriptions?recordId=${r.medical_record_id}`)),
                                },
                                {
                                  label: "Xét nghiệm cận lâm sàng",
                                  icon: "clipboard-text",
                                  onClick: () =>
                                    navigate(withSource(`/doctor/lab-requests?recordId=${r.medical_record_id}`)),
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
        /* 2. KHI ĐÃ CHỌN BỆNH NHÂN: HIỂN THỊ CHI TIẾT ĐỐI CHIẾU ẢNH */
        <div className="mr-detail v2-record-detail clinical-view">
          <RecordTabs record={currentRecord} />
          <div className="mr-row"><h2>Đối chiếu ảnh tổn thương</h2><span>Đã có {capturedCount}/3 mốc ảnh</span></div>

          {/* 3 Mốc Ảnh Đối Chiếu */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {stageCards.map(({ milestone, meta, photo }) => (
              <div key={milestone} className="ds-card mr-photo overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="p-4 border-b border-[var(--base-border-opaque)] flex items-center justify-between">
                    <div>
                      <h2 className="text-xs font-bold text-gray-900">{meta.label}</h2>
                      <span className="text-xs text-gray-500 base-mono">
                        {photo?.taken_at ? new Date(photo.taken_at).toLocaleString("vi-VN") : "Chưa có ảnh"}
                      </span>
                    </div>
                    <span className={`base-tag text-xs font-bold ${meta.tag}`}>
                      {photo ? "Đã ghi nhận" : "Chờ cập nhật"}
                    </span>
                  </div>

                  <div className="relative aspect-4/3 bg-slate-100 overflow-hidden">
                    {photo?.attachment?.file_url || photo?.image_url || photo?.annotated_url ? (
                      <img
                        src={photo.attachment?.file_url || photo.image_url || photo.annotated_url}
                        alt={meta.label}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          const fallback = e.currentTarget.nextElementSibling;
                          if (fallback) fallback.style.display = "flex";
                        }}
                      />
                    ) : null}
                    <div
                      className="w-full h-full flex flex-col items-center justify-center gap-2 bg-slate-50 text-slate-500 px-4 text-center"
                      style={{
                        display: photo?.attachment?.file_url || photo?.image_url || photo?.annotated_url ? "none" : "flex",
                      }}
                    >
                      <div className="w-12 h-12 rounded-full bg-slate-200/70 flex items-center justify-center">
                        <ImageOff size={24} aria-hidden="true" />
                      </div>
                      <span className="text-xs font-semibold text-slate-500">{photo ? "Không tải được ảnh" : "Chưa có ảnh tổn thương"}</span>
                    </div>
                    {/* {photo?.hives_count !== null && photo?.hives_count !== undefined && (
                      <span className="absolute bottom-2 left-2 base-tag base-tag-info text-xs font-mono font-bold bg-white/95">
                        AI: {photo.hives_count} sẩn • AUAS {photo.local_auas ?? 0}
                      </span>
                    )} */}
                  </div>

                  <div className="p-4 space-y-2">
                    <Tooltip content={photo?.context_other || undefined} overflowOnly className="block">
                      <p className={`text-xs line-clamp-2 ${photo?.context_other ? "text-gray-600" : "text-slate-500 italic"}`}>
                        {photo ? (photo.context_other || "Không có ghi chú") : "Chưa có ghi chú từ bệnh nhân"}
                      </p>
                    </Tooltip>
                    {photo?.itch_score !== null && photo?.itch_score !== undefined && (
                      <div className="text-xs base-mono text-gray-500">
                        Điểm ngứa tự khai: <strong>{photo.itch_score}/10</strong>
                      </div>
                    )}
                  </div>
                </div>

                {!photo && (
                  <div className="p-4 pt-0">
                    <div className="text-center py-2 text-xs text-slate-500 italic">
                      Bệnh nhân chưa tải ảnh mốc này
                    </div>
                  </div>
                )}
                {/* <div className="p-4 pt-0">
                  {photo ? (
                    <button
                      type="button"
                      disabled={runningAiId === photo.photo_id}
                      onClick={() => handleRunAi(photo.photo_id)}
                      className="base-btn base-btn-secondary w-full text-xs font-bold justify-center cursor-pointer"
                    >
                      <PencilLine size={17} aria-hidden="true" />
                      <span>{runningAiId === photo.photo_id ? "Đang chạy AI..." : "Chạy lại phân tích AI"}</span>
                    </button>
                  ) : (
                    <div className="text-center py-2 text-xs text-slate-500 italic">
                      Bệnh nhân chưa tải ảnh mốc này
                    </div>
                  )}
                </div> */}
              </div>
            ))}
          </div>

          {/* Tất cả ảnh bệnh nhân đã tải lên (tránh ẩn ảnh thứ 2+ cùng mốc) */}
          {photos.length > 0 && (
            <div className="ds-card p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--base-border-opaque)]">
                <h3 className="text-sm font-bold text-gray-900">
                  Tất cả ảnh ({photos.length})
                </h3>
                <span className="text-xs text-gray-500">Ảnh mới nhất trước</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {photos.slice((currentPage-1)*pageSize,currentPage*pageSize).map((p) => {
                  const msKey = p.milestone === "normal" || p.milestone === "fading" ? "resolved" : p.milestone || "start";
                  const msMeta = MILESTONE_META[msKey] || MILESTONE_META.start;
                  return (
                    <div key={p.photo_id} className="border border-[var(--base-border-opaque)] rounded-lg overflow-hidden flex flex-col justify-between bg-white">
                      <div>
                        <div className="relative aspect-4/3 bg-slate-100 overflow-hidden">
                          {p.attachment?.file_url || p.image_url || p.annotated_url ? (
                            <img
                              src={p.attachment?.file_url || p.image_url || p.annotated_url}
                              alt={msMeta.label}
                              className="w-full h-full object-contain"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                                const fallback = e.currentTarget.nextElementSibling;
                                if (fallback) fallback.style.display = "flex";
                              }}
                            />
                          ) : null}
                          <div
                            className="w-full h-full flex flex-col items-center justify-center gap-2 bg-slate-50 text-slate-500"
                            style={{
                              display: p.attachment?.file_url || p.image_url || p.annotated_url ? "none" : "flex",
                            }}
                          >
                            <ImageOff size={24} aria-hidden="true" />
                            <span className="text-xs font-medium text-slate-500">Không tải được ảnh</span>
                          </div>
                          {/* {p.hives_count !== null && p.hives_count !== undefined && (
                            <span className="absolute bottom-2 left-2 base-tag base-tag-info text-xs font-mono font-bold bg-white/95">
                              AI: {p.hives_count} sẩn • AUAS {p.local_auas ?? 0}
                            </span>
                          )} */}
                        </div>
                        <div className="p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className={`base-tag text-xs font-bold ${msMeta.tag}`}>{msMeta.label}</span>
                            <span className="text-xs base-mono text-gray-600">
                              {p.taken_at ? new Date(p.taken_at).toLocaleString("vi-VN") : "—"}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-gray-800">{p.body_part || "Vùng da tổn thương"}</p>
                          {p.itch_score !== null && p.itch_score !== undefined && (
                            <p className="text-xs base-mono text-gray-500">Ngứa NRS: <strong>{p.itch_score}/10</strong></p>
                          )}
                        </div>
                      </div>
                      {/* <div className="p-3 pt-0">
                        <button
                          type="button"
                          disabled={runningAiId === p.photo_id}
                          onClick={() => handleRunAi(p.photo_id)}
                          className="base-btn base-btn-secondary w-full text-xs font-bold justify-center cursor-pointer"
                        >
                          <PencilLine size={17} aria-hidden="true" />
                          <span>{runningAiId === p.photo_id ? "Đang chạy AI..." : "Chạy lại phân tích AI"}</span>
                        </button>
                      </div> */}
                    </div>
                  );
                })}
              </div>
              <Pagination totalItems={photos.length} currentPage={currentPage} pageSize={pageSize}
                onPageChange={setCurrentPage} onPageSizeChange={setPageSize} />
            </div>
          )}

          <p className="ds-card p-4">Ghi nhận xét về ảnh trong kết luận chung ở mục Khám và đơn thuốc.</p>
        </div>
      )}
    </div>
  );
}
