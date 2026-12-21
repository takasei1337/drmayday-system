import { ArrowLeft, Camera, ImageOff, LoaderCircle, Upload } from "lucide-react";
import { useResource, useList } from "../../hooks/useList";
import LoadState from "../../components/common/LoadState";
import Pagination from "../../components/ui/Pagination";
import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { medicalRecordService, patientTrackingService } from "../../services";
import { CardSkeleton, ConfirmDialog, TabBar, Select, Tooltip } from "../../components/ui";

const LOCATION_LABELS = {
  arms: "Cánh tay / Cẳng tay",
  legs: "Đùi / Cẳng chân",
  trunk: "Thân mình / Bụng lưng",
  face: "Vùng mặt / Cổ",
  general: "Rải rác toàn thân",
};

const MILESTONE_MAP = {
  onset: { db: "start", label: "1. Khởi phát" },
  peak: { db: "peak", label: "2. Đỉnh điểm" },
  remission: { db: "resolved", label: "3. Thuyên giảm" },
};

function dbMilestoneToLabel(m) {
  if (m === "start") return "1. Khởi phát";
  if (m === "peak") return "2. Đỉnh điểm";
  if (m === "fading") return "3. Thoái lui";
  return "3. Thuyên giảm";
}

export default function LesionTracker({ readOnly = false, embedded = false, recordId: recordIdProp = null }) {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [phase, setPhase] = useState(""); // onset, peak, remission
  const [location, setLocation] = useState("");
  const [itchScore, setItchScore] = useState(null);
  const [notes, setNotes] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [confirmSampleOpen, setConfirmSampleOpen] = useState(false);

  const { page, limit, setPage, setLimit, params, change } = useList(5);
  const records = useResource(
    (signal) =>
      recordIdProp
        ? Promise.resolve({ items: [] })
        : medicalRecordService.listRecords({ status: "in_progress", limit: 100 }, { signal, silent: true }),
    [recordIdProp]
  );
  const active = (records.data?.items || []).filter((r) => r.status === "in_progress");
  const chosen =
    recordIdProp != null
      ? String(recordIdProp)
      : params.get("recordId") || (active.length === 1 ? String(active[0].medical_record_id) : "");
  const activeRecordId =
    recordIdProp != null
      ? Number(recordIdProp)
      : active.find((r) => String(r.medical_record_id) === chosen)?.medical_record_id;
  const [error,setError] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadGallery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const allEpisodes = await patientTrackingService.getMyLesionEpisodes({ silent: true });
      const episodes = recordIdProp
        ? allEpisodes.filter((ep) => Number(ep.medical_record_id) === Number(recordIdProp))
        : allEpisodes;

      const collected = [];
      const seenPhotoIds = new Set();
      for (const ep of episodes) {
        const [locs, epPhotos] = await Promise.all([
          patientTrackingService.getLesionLocationsByEpisode(ep.episode_id, { silent: true }),
          patientTrackingService.getLesionPhotos({ episode_id: ep.episode_id, medical_record_id: ep.medical_record_id }, { silent: true }),
        ]);
        const pushPhoto = (p, bodyPart, locNote) => {
          if (!p || (p.medical_record_id != null && String(p.medical_record_id) !== String(ep.medical_record_id)) || seenPhotoIds.has(String(p.photo_id))) return;
          seenPhotoIds.add(String(p.photo_id));
          collected.push({
            id: p.photo_id,
            recordId: ep.medical_record_id,
            phase_label: dbMilestoneToLabel(p.milestone),
            date: p.taken_at
              ? new Date(p.taken_at).toLocaleString("vi-VN", {
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "—",
            location: bodyPart || "Vùng da tổn thương",
            url: p.annotated_url || p.image_url || p.attachment?.file_url || "",
            notes: locNote || ep.description || "Không có ghi chú",
            hives_count: p.hives_count !== null && p.hives_count !== undefined ? Number(p.hives_count) : null,
            local_auas: p.local_auas !== null && p.local_auas !== undefined ? Number(p.local_auas) : null,
            itch_score: p.itch_score !== null && p.itch_score !== undefined ? Number(p.itch_score) : null,
          });
        };
        for (const loc of locs) {
          const pList = Array.isArray(loc.photos) ? loc.photos : [];
          for (const p of pList) {
            pushPhoto(p, loc.body_part, loc.context_other);
          }
        }
        for (const p of epPhotos) {
          if (String(p.medical_record_id) === String(ep.medical_record_id) || (p.episode_id && String(p.episode_id) === String(ep.episode_id))) pushPhoto(p, p.body_part || "Vùng da tổn thương", ep.description);
        }
      }

      setPhotos(collected);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [recordIdProp]);

  useEffect(() => {
    loadGallery();
  }, [loadGallery]);

  const sampleRequest = useRef(null);
  const [sample, setSample] = useState(false);
  useEffect(() => () => {
    if (previewUrl.startsWith("blob:")) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    setPhase("");
    setLocation("");
    setItchScore(null);
    setNotes("");
    setSelectedFile(null);
    setPreviewUrl("");
    setSample(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    return () => sampleRequest.current?.abort();
  }, [activeRecordId]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    sampleRequest.current?.abort();
    setSample(false);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleUseSampleImage = async () => {
    sampleRequest.current?.abort();
    const controller = new AbortController();
    sampleRequest.current = controller;
    try {
      const samplePath =
        phase === "peak"
          ? "/images/clinic/clinic-examination.jpg"
          : "/images/clinic/clinic-urticaria-rash.jpg";
      const resp = await fetch(samplePath, { signal: controller.signal });
      if (!resp.ok) throw new Error();
      const blob = await resp.blob();
      if (!blob.type.startsWith("image/")) throw new Error();
      if (controller.signal.aborted) return;
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSample(true);
      const file = new File([blob], `sample_${phase}_${Date.now()}.jpg`, {
        type: blob.type || "image/jpeg",
      });
      setSelectedFile(file);
      setPreviewUrl(samplePath);

    } catch {
      if (controller.signal.aborted) return;
      toast.error("Không thể nạp ảnh mẫu. Vui lòng chọn tệp từ máy.");
    }
  };

  const missing = !activeRecordId ? "Chọn hồ sơ đang điều trị để lưu ảnh."
    : !phase ? "Chọn giai đoạn tổn thương."
    : !location ? "Chọn vị trí tổn thương."
    : itchScore == null ? "Chọn mức độ ngứa từ 0 đến 10."
    : !selectedFile ? "Chọn tệp ảnh để lưu vào hồ sơ." : "";
  const handleUpload = async (e) => {
    e.preventDefault();
    if (uploading || missing) return;
    if (sample) {
      setConfirmSampleOpen(true);
      return;
    }
    await submitUpload();
  };

  const submitUpload = async () => {
    if (uploading || missing) return;
    setConfirmSampleOpen(false);
    sampleRequest.current?.abort();
    setUploading(true);
    try {
      const fresh = await medicalRecordService.getById(activeRecordId);
      if (fresh.status !== "in_progress") throw new Error("Hồ sơ không còn hoạt động. Hãy tải lại danh sách.");
      if (!activeRecordId) {
        toast.error("Vui lòng hoàn thành Sàng lọc ban đầu để tạo hồ sơ bệnh án trước khi tải ảnh tổn thương!");
        return;
      }

      // 1. Upload file vào bảng `tepdinhkem` & Sub DB
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("purpose", "LESION_PHOTO");
      formData.append("medical_record_id", String(activeRecordId));
      if (notes.trim()) {
        formData.append("description", notes.trim());
      }

      const upData = await patientTrackingService.uploadImageAttachment(formData);
      const attachmentId = upData?.attachment_id || upData?.id;
      if (!attachmentId) {
        throw new Error("Tải tệp lên thành công nhưng thiếu mã tệp đính kèm");
      }

      // 2. Lấy hoặc khởi tạo đợt tổn thương đang hoạt động (`dottonthuongda`)
      let episodeId = null;
      const epList = await patientTrackingService.getMyLesionEpisodes({ silent: true });
      const matching = epList.find(ep => String(ep.medical_record_id) === String(activeRecordId));
      if (matching) {
        episodeId = matching.episode_id;
      } else {
        const createdEp = await patientTrackingService.createLesionEpisode({
          medical_record_id: Number(activeRecordId),
          name: `Đợt tổn thương ngày ${new Date().toLocaleDateString("vi-VN")}`,
          description: notes.trim() || "Theo dõi tổn thương sẩn phù 3 mốc",
        });
        episodeId = createdEp?.episode_id;
      }

      // 3. Lấy hoặc tạo vị trí cơ thể (`vitritonthuong`)
      const bodyPartLabel = LOCATION_LABELS[location] || "Cánh tay / Cẳng tay";
      const locList = await patientTrackingService
        .getLesionLocationsByEpisode(episodeId, { silent: true })
        ;
      const existingLoc = locList.find((l) => l.body_part === bodyPartLabel);

      let locationId = existingLoc?.lesion_location_id || existingLoc?.location_id || null;
      if (!locationId) {
        const createdLoc = await patientTrackingService.createLesionLocation({
          episode_id: Number(episodeId),
          body_part: bodyPartLabel,
          context_other: notes.trim() || null,
        });
        locationId = createdLoc?.lesion_location_id || createdLoc?.location_id;
      }

      // 4. Lưu bản ghi ảnh chụp 3 mốc (`anhchuptonthuong`)
      const milestoneDb = MILESTONE_MAP[phase]?.db || "start";
      const photoData = await patientTrackingService.createLesionPhoto({
        episode_id: Number(episodeId),
        location_id: Number(locationId),
        attachment_id: Number(attachmentId),
        milestone: milestoneDb,
        itch_score: String(itchScore),
      });
      const photoId = photoData?.photo_id;
      if (!photoId) throw new Error("Chưa xác nhận được mã ảnh tổn thương.");

      // 5. Kích hoạt AI Wheal Counter tự động đếm nốt sẩn & tính AUAS cục bộ
      let aiMsg = "";
      if (photoId) {
        try {
          const aiData = await patientTrackingService.runAiInference(photoId, { silent: true });
          if (aiData?.hives_count !== undefined) {
            aiMsg = ` — AI phát hiện ${aiData.hives_count} nốt sẩn (AUAS: ${aiData.local_auas})`;
          }
        } catch {
          // Non-blocking AI inference
        }
      }

      toast.success(`Đã lưu ảnh tổn thương vào hồ sơ${aiMsg}!`);
      setNotes("");
      setSample(false);
      setPhase("");
      setLocation("");
      setItchScore(null);
      setSelectedFile(null);
      setPreviewUrl("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      await loadGallery();
    } catch (err) {
      toast.error(err.message || "Tải ảnh tổn thương thất bại");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      {!recordIdProp && (
        <LoadState {...records}>
          <div className="ds-card p-4">
            <Select label="Hồ sơ nhận ảnh" searchable disabled={uploading || !active.length} value={activeRecordId || ""}
              onChange={e => { change({recordId:e.target.value}); setSelectedFile(null); setPreviewUrl(""); setNotes(""); }}>
              <option value="">{active.length ? "Chọn hồ sơ đang điều trị" : "Chưa có hồ sơ đang điều trị"}</option>
              {active.map(r => <option key={r.medical_record_id} value={r.medical_record_id}>HS-{r.medical_record_id}</option>)}
            </Select>
          </div>
        </LoadState>
      )}
      {/* Header (Chỉ hiển thị khi mở trang độc lập) */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[var(--base-border-opaque)]">
          <h1 className="text-lg sm:text-xl font-bold text-[var(--base-brand-navy)] tracking-tight">
            Kho ảnh tổn thương
          </h1>
          <Link
            to="/patient"
            className="base-btn base-btn-secondary base-btn-sm self-start sm:self-auto cursor-pointer"
          >
            <ArrowLeft aria-hidden="true" size={18} />
            <span>Trang chủ</span>
          </Link>
        </div>
      )}

      {/* Module Grouped Sub-navigation (Chỉ hiển thị khi mở trang độc lập) */}
      {!embedded && (
        <TabBar
          tabs={[
            { id: "uas7", label: "Chấm điểm hoạt tính", icon: "task-square" },
            { id: "lesions", label: "Ảnh tổn thương", icon: "camera" },
          ]}
          activeTab="lesions"
          onChange={(tabId) => {
            if (tabId === "uas7") navigate("/patient/uas7");
          }}
          variant="underline"
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Upload Form (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {readOnly ? <p className="ds-card p-5">Chỉ có thể tải ảnh lên trong đợt điều trị.</p> : <form onSubmit={handleUpload} className="ds-card p-5">
            <fieldset disabled={uploading} className="min-w-0 space-y-4">
            <div className="pb-3 border-b border-[var(--base-border-opaque)]">
              <h2 className="text-sm font-semibold text-gray-900">Thêm ảnh tổn thương</h2>
            </div>

            {/* Mốc giai đoạn */}
            <div>
              <label className="text-xs font-bold text-gray-900 block mb-1.5">Giai đoạn *</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "onset", label: "Khởi phát" },
                  { id: "peak", label: "Đỉnh điểm" },
                  { id: "remission", label: "Thuyên giảm" },
                ].map((p) => (
                  <button
                    type="button"
                    key={p.id} aria-pressed={phase === p.id}
                    onClick={() => setPhase(p.id)}
                    className={`min-h-11 py-2 px-1 text-xs font-bold rounded-lg border text-center transition-all cursor-pointer ${
                      phase === p.id
                        ? "bg-[var(--dm-soft)] border-[var(--base-brand-blue)] text-[var(--base-brand-navy)]"
                        : "border-[var(--base-border-opaque)] text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Vị trí cơ thể */}
            <div>
              <label className="text-xs font-bold text-gray-900 block mb-1.5">
                Vị trí tổn thương xuất hiện *
              </label>
              <Select placeholder="Chọn vị trí" aria-label="Vị trí tổn thương" disabled={uploading}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="text-xs rounded-2xl"
              >
                <option value="arms">Cánh tay / Cẳng tay</option>
                <option value="legs">Đùi / Cẳng chân</option>
                <option value="trunk">Thân mình / Bụng lưng</option>
                <option value="face">Vùng mặt / Cổ</option>
                <option value="general">Rải rác toàn thân</option>
              </Select>
            </div>

            {/* Điểm ngứa tại chỗ NRS (0-10) */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold text-gray-900">
                  Mức độ ngứa tại vị trí chụp (NRS)
                </label>
              </div>
              <div role="group" aria-label="Mức độ ngứa từ 0 đến 10" className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {Array.from({ length: 11 }, (_, score) => (
                  <button key={score} type="button" aria-pressed={score === itchScore}
                    onClick={() => setItchScore(score)}
                    className="min-h-11 rounded-lg border text-sm aria-pressed:bg-[var(--base-brand-navy)] aria-pressed:text-white">
                    {score}
                  </button>
                ))}
              </div>
            </div>

            {/* Upload Box */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-gray-900">Tệp ảnh tổn thương *</label>
                <button
                  type="button"
                  onClick={handleUseSampleImage}
                  className="text-xs font-bold text-[var(--base-brand-blue)] hover:underline cursor-pointer"
                >
                  + Dùng ảnh mẫu lâm sàng
                </button>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full border-2 border-dashed border-[#091F5B]/20 hover:border-[#244A96] rounded-[14px] p-5 text-center cursor-pointer ds-transition bg-[var(--dm-canvas)]"
              >
                {previewUrl ? (
                  <div className="space-y-2">
                    <img
                      src={previewUrl}
                      alt=""
                      className="h-32 mx-auto rounded-[12px] object-cover border border-[#091F5B]/10"
                    />
                    <p className="text-xs font-bold text-[var(--dm-ink)]">
                      Đổi ảnh khác
                    </p>
                    {selectedFile?.name && (
                      <p className="text-xs text-[var(--dm-muted)] truncate">
                        {selectedFile.name}
                      </p>
                    )}
                  </div>
                ) : (
                  <>
                    <Camera className="mx-auto mb-2 text-[var(--dm-accent)]" aria-hidden="true" size={28} />
                    <span className="text-xs font-bold text-[var(--dm-ink)] block">
                      Chọn ảnh tổn thương
                    </span>
                    <span className="text-xs text-[var(--dm-muted)] mt-1 block">
                      Định dạng JPG, PNG hoặc WebP (tối đa 5 MB)
                    </span>
                  </>
                )}
              </button>
            </div>

            {/* Ghi chú */}
            <div>
              <label className="text-xs font-bold text-gray-900 block mb-1.5">
                Ghi chú triệu chứng kèm theo
              </label>
              <textarea aria-label="Ghi chú triệu chứng kèm theo"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ví dụ, da nóng rát sau khi tắm nước ấm"
                className="base-input text-sm"
              ></textarea>
            </div>

            {sample && <p role="alert" className="text-sm font-bold">Ảnh mẫu lâm sàng. Chọn ảnh của bạn trước khi lưu vào hồ sơ.</p>}
            {missing && <p role="status" className="text-sm">{missing}</p>}
            <button
              type="submit"
              disabled={uploading || Boolean(missing)}
              className="base-btn base-btn-primary w-full py-2.5 font-bold justify-center cursor-pointer"
            >
              {uploading ? (
                <LoaderCircle aria-hidden="true" size={18} className="v2-spinner" />
              ) : (
                <Upload aria-hidden="true" size={18} />
              )}
              <span>
                {uploading ? "Đang lưu ảnh…" : "Lưu ảnh vào hồ sơ"}
              </span>
            </button>
            </fieldset>
          </form>}
        </div>

        {/* Gallery 3 Mốc (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--base-border-opaque)]">
            <h2 className="text-sm font-semibold text-gray-900">
              Ảnh đã lưu
            </h2>
          </div>

          {error ? <LoadState error={error} retry={loadGallery} /> : loading ? (
            <CardSkeleton count={3} />
          ) : photos.length === 0 ? (
            <div className="ds-card p-6 text-xs text-gray-500 text-center">
              Hồ sơ này chưa có ảnh tổn thương.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {photos.slice((page-1)*limit,page*limit).map((item) => (
                <div key={item.id} className="ds-card overflow-hidden group">
                  <div className="relative aspect-4/3 bg-slate-100 overflow-hidden">
                    {item.url ? (
                      <img
                        src={item.url}
                        alt={item.notes}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                          const fallback = e.currentTarget.nextElementSibling;
                          if (fallback) fallback.style.display = "flex";
                        }}
                      />
                    ) : null}
                    <div
                      className="w-full h-full flex flex-col items-center justify-center gap-2 bg-slate-50 text-slate-500"
                      style={{ display: item.url ? "none" : "flex" }}
                    >
                      <ImageOff aria-hidden="true" size={18} />
                      <span className="text-xs font-medium text-slate-500">Không tải được ảnh</span>
                    </div>
                    <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1.5">
                      <span className="base-tag base-tag-neutral text-xs font-bold rounded bg-white/95">
                        {item.phase_label}
                      </span>
                      {item.recordId && (
                        <span className="base-tag base-tag-info text-xs base-mono font-bold rounded bg-white/95">
                          HS-{item.recordId}
                        </span>
                      )}
                    </div>
                    {/* {item.hives_count !== null && (
                      <span className="absolute bottom-2 right-2 base-tag base-tag-info text-xs base-mono font-bold rounded bg-white">
                        AI: {item.hives_count} nốt • AUAS {item.local_auas ?? 0}
                      </span>
                    )} */}
                  </div>
                  <div className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-gray-900">{item.location}</span>
                      <span className="base-mono text-xs text-gray-500">{item.date}</span>
                    </div>
                    <Tooltip content={item.notes || undefined} overflowOnly className="block">
                      <p className="text-xs text-gray-600 line-clamp-2">{item.notes}</p>
                    </Tooltip>
                    {item.itch_score !== null && (
                      <div className="text-xs base-mono text-gray-500 pt-0.5">
                        Điểm ngứa NRS: <strong>{item.itch_score}/10</strong>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
          {!error && !loading && <Pagination currentPage={page} pageSize={limit} totalItems={photos.length}
            onPageChange={setPage} onPageSizeChange={setLimit} />}
        </div>
      </div>
      <ConfirmDialog
        open={confirmSampleOpen}
        onClose={() => !uploading && setConfirmSampleOpen(false)}
        onConfirm={submitUpload}
        loading={uploading}
        title="Xác nhận lưu ảnh mẫu"
        message="Đây là ảnh mẫu minh họa. Bạn chắc chắn muốn lưu ảnh này vào hồ sơ đang điều trị?"
        confirmLabel="Lưu ảnh"
        cancelLabel="Chọn ảnh khác"
      />
    </div>
  );
}
