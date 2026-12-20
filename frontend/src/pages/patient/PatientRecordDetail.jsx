import { CalendarDays, Clock3, FlaskConical, FolderHeart, History, Pill, Stethoscope, TriangleAlert, UserRound } from "lucide-react";
import { Sessions } from "../../components/common/Records";
import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  getStoredUser,
  isForbiddenError,
  isNotFoundError,
  medicalRecordService,
} from "../../services";
import {
  Button,
  DetailSkeleton,
  StatusBadge,
  TabBar,
  Tooltip,
  getClinicalTypeMeta,
  getLabStatusMeta,
  getMedicalRecordStatusMeta,
} from "../../components/ui";
import "./patient.css";
import Uas7Tracker from "./Uas7Tracker";
import ScreeningForm from "./ScreeningForm";
import LesionTracker from "./LesionTracker";

function formatDateTime(iso) {
  if (!iso) return "Chưa cập nhật";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("vi-VN");
}

function buildQuestionLabelMap(template) {
  const map = new Map();
  if (!template || !Array.isArray(template.sections)) return map;
  for (const sec of template.sections) {
    for (const q of sec.questions || []) {
      map.set(String(q.question_id), {
        question_text: q.question_text,
        section_title: sec.title,
        options: Array.isArray(q.options) ? q.options : [],
      });
    }
  }
  return map;
}

function formatAnswerDisplay(ans, questionMeta) {
  if (ans.answer_text) return ans.answer_text;
  if (ans.question_option_id && questionMeta?.options?.length) {
    const matched = questionMeta.options.find(
      (opt) => String(opt.id) === String(ans.question_option_id)
    );
    if (matched) return matched.option_text || matched.option_value;
  }
  if (ans.answer_value && typeof ans.answer_value === "object") {
    if (Array.isArray(ans.answer_value.values)) {
      return ans.answer_value.values.join(", ");
    }
    if (ans.answer_value.value !== undefined) {
      return String(ans.answer_value.value);
    }
    return JSON.stringify(ans.answer_value);
  }
  return "Chưa ghi nhận câu trả lời";
}

function normalizeLabDisplay(rawLabs) {
  return (Array.isArray(rawLabs) ? rawLabs : []).map((row) => {
    const metrics = [];
    let parsedItem = null;
    if (Array.isArray(row.items) && row.items.length > 0) {
      const first = row.items[0];
      try {
        parsedItem = first.result_value ? JSON.parse(first.result_value) : null;
      } catch {
        parsedItem = null;
      }
    }
    const src = parsedItem && typeof parsedItem === "object" ? { ...parsedItem, ...row } : row;
    if (src.ige_toan_phan != null) metrics.push({ key: "ige", label: "IgE toàn phần", value: String(src.ige_toan_phan), unit: "IU/mL" });
    if (src.wbc != null) metrics.push({ key: "wbc", label: "Bạch cầu (WBC)", value: String(src.wbc), unit: "G/L" });
    if (src.eo != null) metrics.push({ key: "eo", label: "Bạch cầu ái toan (Eo)", value: String(src.eo), unit: "G/L" });
    if (src.crp != null) metrics.push({ key: "crp", label: "CRP", value: String(src.crp), unit: "mg/L" });
    if (src.anti_tpo != null) metrics.push({ key: "anti_tpo", label: "Anti-TPO", value: String(src.anti_tpo), unit: "IU/mL" });
    if (src.tsh != null) metrics.push({ key: "tsh", label: "TSH", value: String(src.tsh), unit: "mIU/L" });
    if (src.ket_qua_test_lay_da != null && String(src.ket_qua_test_lay_da).trim() !== "") {
      metrics.push({ key: "prick", label: "Test lẩy da", value: String(src.ket_qua_test_lay_da), unit: "" });
    }

    const rawText = typeof row.items?.[0]?.result_value === "string" ? row.items[0].result_value.trim() : "";
    const isRawJson = Boolean(parsedItem && typeof parsedItem === "object") || (/^\{.*\}$/.test(rawText));
    if (metrics.length === 0 && !isRawJson && /[•·]/.test(rawText)) {
      rawText.split(/\s*[•·]\s*/).filter(Boolean).forEach((part, idx) => {
        const sep = part.indexOf(":");
        if (sep > 0) {
          metrics.push({
            key: `raw-${idx}`,
            label: part.slice(0, sep).trim(),
            value: part.slice(sep + 1).trim(),
            unit: "",
          });
        } else {
          metrics.push({ key: `raw-${idx}`, label: `Chỉ số ${idx + 1}`, value: part.trim(), unit: "" });
        }
      });
    }

    const itemNames = Array.isArray(row.items)
      ? row.items.map((it) => it.test_name).filter(Boolean).join(", ")
      : "";
    const statusRaw = row.trang_thai || row.status || (metrics.length > 0 ? "HOAN_THANH" : "CHO_KET_QUA");
    return {
      lab_result_id: row.ma_ket_qua_can_lam_sang || row.lab_result_id || row.id,
      test_name: row.xet_nghiem_khac || itemNames || "Xét nghiệm cận lâm sàng",
      metrics,
      result_value: metrics.length > 0 ? null : isRawJson ? "Chưa có chỉ số chi tiết." : rawText || null,
      status: statusRaw,
    };
  });
}

function normalizePrescriptions(rxHeaders) {
  const flat = [];
  for (const h of Array.isArray(rxHeaders) ? rxHeaders : []) {
    const items = Array.isArray(h.items) ? h.items : [];
    for (const it of items) {
      flat.push({
        orderId: h.ma_don_thuoc || h.prescription_id,
        drug_name: it.ten_thuoc || it.ten_thuoc_bo_sung || "Thuốc điều trị",
        dosage: it.lieu_dung || "Theo chỉ dẫn bác sĩ",
        quantity: it.thoi_gian_dung || "Theo đơn",
        note: h.notes || "Tuân thủ đúng liều dùng của bác sĩ.",
        stop_notice: h.stop_medication_next_visit ? h.medications_to_stop : null,
      });
    }
  }
  return flat;
}

export default function PatientRecordDetail() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();


  const validTabs = ["overview", "uas7", "uct", "lesions"];
  const rawTab = searchParams.get("tab") || "overview";
  const activeTab = validTabs.includes(rawTab) ? rawTab : "overview";
  const setActiveTab = (nextTab) => {
    const next = new URLSearchParams(searchParams);
    next.delete("section");
    if (nextTab === "overview") next.delete("tab");
    else next.set("tab", nextTab);
    setSearchParams(next, { replace: true });
  };

  const [bundle, setBundle] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);
  const [closing, setClosing] = useState(false);

  const loadRecord = useCallback(
    async (signal) => {
      if (!id) return;
      setLoading(true);
      setErrorState(null);
      try {
        const data = await medicalRecordService.getFullRecordBundle(id, {
          expectedPatientId: getStoredUser()?.user_id ?? null,
          silent: true,
          signal,
        });
        if (signal?.aborted) return;
        if (String(data?.medical_record_id) !== id ||
            (data.patient_id != null && String(data.patient_id) !== String(getStoredUser()?.user_id))) {
          setBundle(null);
          setErrorState({ kind: "forbidden", message: "Hồ sơ không thuộc tài khoản của bạn." });
          return;
        }
        setBundle(data);
      } catch (err) {
        if (err?.code === "ERR_CANCELED" || signal?.aborted) return;
        setBundle(null);
        if (isNotFoundError(err)) {
          setErrorState({
            kind: "not_found",
            message: err.message || `Không tìm thấy hồ sơ bệnh án #${id}.`,
          });
        } else if (isForbiddenError(err)) {
          setErrorState({
            kind: "forbidden",
            message: err.message || "Bạn không có quyền xem hồ sơ bệnh án này.",
          });
        } else {
          setErrorState({
            kind: "error",
            message: err.message || "Không thể tải chi tiết hồ sơ bệnh án.",
          });
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRecord(controller.signal);
    return () => controller.abort();
  }, [loadRecord]);

  const section = searchParams.get("section");
  useEffect(() => {
    if (loading || activeTab !== "overview" || !["labs", "prescriptions"].includes(section)) return;
    const target = document.getElementById(section);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center" });
  }, [section, activeTab, loading, bundle]);

  const handleCloseToPending = async () => {
    if (!bundle) return;
    setClosing(true);
    try {
      await medicalRecordService.closeRecord(bundle.medical_record_id);
      toast.success("Đã gửi hồ sơ vào hàng đợi tiếp nhận của bác sĩ!");
      await loadRecord();
    } catch (err) {
      toast.error(err.message || "Không thể đóng/gửi hồ sơ");
    } finally {
      setClosing(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto">
        <DetailSkeleton />
      </div>
    );
  }

  if (errorState) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="ds-card p-8 text-center space-y-4">
          <div className="h-12 w-12 mx-auto rounded-full bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center">
            <TriangleAlert aria-hidden="true" size={18} />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[var(--dm-ink)]">
              {errorState.kind === "not_found"
                ? "Hồ sơ bệnh án không tồn tại"
                : errorState.kind === "forbidden"
                ? "Không có quyền truy cập"
                : "Không thể tải hồ sơ bệnh án"}
            </h1>
            <p className="text-xs text-[var(--dm-muted)]">{errorState.message}</p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2">

            {errorState.kind === "error" && (
              <Button variant="primary" size="sm" onClick={() => loadRecord()}>
                Thử lại
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!bundle) return null;

  const statusMeta = getMedicalRecordStatusMeta(bundle.status);
  const typeMeta = getClinicalTypeMeta(bundle.clinical_type || bundle.loai_benh_an);
  const questionMap = buildQuestionLabelMap(bundle.template);
  const prescriptions = normalizePrescriptions(bundle.prescriptions);
  const labResults = normalizeLabDisplay(bundle.lab_results);

  return (
    <div className="pt-care base-page-stack">
      <div className="pt-title">
        <h1>Hồ sơ {bundle.record_code}</h1>
        <StatusBadge variant={statusMeta.variant} label={statusMeta.label} dot />
        <div className="flex items-center flex-wrap gap-2 sm:ml-auto">
          {bundle.status === "draft" && (
            <Button
              variant="primary"
              size="sm"
              loading={closing}
              className="!whitespace-nowrap shrink-0"
              onClick={handleCloseToPending}
            >
              Gửi hồ sơ
            </Button>
          )}

        </div>
      </div>

      {/* Tabs gắn chặt theo từng Bệnh án */}
      <div className="pt-record-tabs ds-card px-[var(--space-card-pad)] pt-2">
        <TabBar
          tabs={[
            { id: "overview", label: "Tổng quan", icon: "document-text" },
            { id: "uas7", label: "Nhật ký", icon: "task-square" },
            { id: "uct", label: "Khảo sát UCT", icon: "edit-2" },
            { id: "lesions", label: "Ảnh tổn thương", icon: "camera" },
          ]}
          activeTab={activeTab}
          onChange={setActiveTab}
          variant="underline"
        />
      </div>

      {activeTab === "uas7" && (
        <Uas7Tracker
          key={id} embedded
          recordId={bundle.medical_record_id}
          recordStatus={bundle.status}
          clinicalType={bundle.clinical_type}
        />
      )}

      {activeTab === "uct" && (
        <ScreeningForm key={id} readOnly={bundle.status !== "in_progress"} embedded recordId={bundle.medical_record_id} />
      )}

      {activeTab === "lesions" && (
        <LesionTracker key={id} readOnly={bundle.status !== "in_progress"} embedded recordId={bundle.medical_record_id} />
      )}

      {activeTab === "overview" && (
      <div className="base-page-stack">

      {/* Overview Metadata */}
      <div className="pt-summary ds-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        <div>
          <span className="text-[var(--dm-muted)] block mb-0.5"><UserRound aria-hidden="true" size={17} /> Bệnh nhân</span>
          <Tooltip content={bundle.patient_name || undefined}>
            <strong className="text-[var(--dm-ink)]">{bundle.patient_name || "Chủ hồ sơ"}</strong>
          </Tooltip>
        </div>
        <div>
          <span className="text-[var(--dm-muted)] block mb-0.5"><FolderHeart aria-hidden="true" size={17} /> Loại hồ sơ</span>
          <Tooltip content={bundle.template?.name || typeMeta.label || undefined}>
            <strong className="text-[var(--dm-ink)]">
              {bundle.template?.name || typeMeta.label}
            </strong>
          </Tooltip>
        </div>
        <div>
          <span className="text-[var(--dm-muted)] block mb-0.5"><CalendarDays aria-hidden="true" size={17} /> Ngày tạo hồ sơ</span>
          <Tooltip content={bundle.created_at ? formatDateTime(bundle.created_at) : undefined}>
            <strong className="base-mono text-[var(--dm-ink)]">{formatDateTime(bundle.created_at)}</strong>
          </Tooltip>
        </div>
        <div>
          <span className="text-[var(--dm-muted)] block mb-0.5"><Clock3 aria-hidden="true" size={17} /> Cập nhật gần nhất</span>
          <Tooltip content={bundle.updated_at ? formatDateTime(bundle.updated_at) : undefined}>
            <strong className="base-mono text-[var(--dm-ink)]">{formatDateTime(bundle.updated_at)}</strong>
          </Tooltip>
        </div>
        <div className="sm:col-span-2 lg:col-span-4 pt-3 border-t border-[#091F5B]/10">
          <span className="text-[var(--dm-muted)] block mb-1"><Stethoscope aria-hidden="true" size={17} /> Chẩn đoán và lời dặn của bác sĩ</span>
          <div className="text-[var(--dm-ink)] font-medium">
            {bundle.instructions || "Chưa có kết luận của bác sĩ."}
          </div>
        </div>
      </div>


      {/* Prescriptions & Lab Results */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div id="prescriptions" tabIndex={-1} className="ds-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--dm-ink)] pb-2 border-b border-[#091F5B]/10">
            <Pill aria-hidden="true" size={17} /> Đơn thuốc ({bundle.prescriptions.length})
          </h2>
          {prescriptions.length === 0 ? (
            <div className="p-3 rounded-[10px] bg-[var(--dm-canvas)] text-xs text-[var(--dm-muted)]">
              Chưa có đơn thuốc nào được kê cho hồ sơ này.
            </div>
          ) : (
            <div className="divide-y divide-[#091F5B]/8 rounded-[12px] bg-[#F8FAFC] border border-[#091F5B]/8 overflow-hidden">
              {prescriptions.map((p, idx) => (
                <div key={idx} className="p-3 text-xs">
                  <div className="flex items-center justify-between gap-2 font-bold text-[var(--dm-ink)]">
                    <span className="flex items-center flex-wrap gap-2">
                      <span>{p.drug_name}</span>
                      {p.orderId && (
                        <span className="base-tag base-tag-neutral text-[11px] font-semibold">
                          Đơn #{p.orderId}
                        </span>
                      )}
                    </span>
                    <span className="base-mono text-[var(--dm-accent)] shrink-0">{p.quantity}</span>
                  </div>
                  <p className="text-[#334155] mt-0.5">Liều dùng: {p.dosage}</p>
                  <p className="text-[var(--dm-muted)] mt-0.5">{p.note}</p>
                  {p.stop_notice && (
                    <p className="text-[#B45309] font-semibold mt-1">
                      Lưu ý ngừng thuốc: {p.stop_notice}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div id="labs" tabIndex={-1} className="ds-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--dm-ink)] pb-2 border-b border-[#091F5B]/10">
            <FlaskConical aria-hidden="true" size={17} /> Kết quả xét nghiệm ({labResults.length})
          </h2>
          {labResults.length === 0 ? (
            <div className="p-3 rounded-[10px] bg-[var(--dm-canvas)] text-xs text-[var(--dm-muted)]">
              Chưa có kết quả xét nghiệm cho hồ sơ này.
            </div>
          ) : (
            <div className="pt-lab-list">
              {labResults.map((lab) => {
                const labMeta = getLabStatusMeta(lab.status);
                return (
                  <div key={lab.lab_result_id} className="pt-lab-item">
                    <div className="pt-lab-head">
                      <span className="pt-lab-title">{lab.test_name}</span>
                      <StatusBadge variant={labMeta.variant} label={labMeta.label} size="sm" />
                    </div>
                    {lab.metrics.length > 0 ? (
                      <dl className="pt-lab-metrics">
                        {lab.metrics.map((m) => (
                          <div key={m.key} className="pt-lab-row">
                            <dt>{m.label}</dt>
                            <dd>
                              <Tooltip content={`${m.label}: ${m.value}${m.unit ? " " + m.unit : ""}`}>
                                <span>
                                  <strong>{m.value}</strong>
                                  {m.unit && <span className="pt-lab-unit"> {m.unit}</span>}
                                </span>
                              </Tooltip>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : (
                      <p className="pt-lab-empty">
                        {lab.result_value || "Đang chờ kết quả từ phòng xét nghiệm"}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <Sessions key={id} id={id} />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <details className="ds-card p-5 space-y-3">
          <summary className="font-semibold cursor-pointer">Thông tin đã khai ({bundle.answers?.length || 0})</summary>
          {!bundle.answers || bundle.answers.length === 0 ? (
            <div className="p-3 rounded-[10px] bg-[var(--dm-canvas)] text-xs text-[var(--dm-muted)]">
              Chưa có thông tin đã khai.
            </div>
          ) : (
            <div className="space-y-2.5">
              {bundle.answers.map((ans) => {
                const qMeta = questionMap.get(String(ans.question_id));
                return (
                  <div
                    key={ans.id || ans.question_id}
                    className="p-3 rounded-[12px] bg-[var(--dm-canvas)] text-xs"
                  >
                    <div className="font-semibold text-[var(--dm-ink)]">
                      {qMeta?.question_text || `Câu hỏi ${ans.question_id}`}
                    </div>
                    <div className="text-[var(--dm-ink)] font-medium mt-1">
                      {formatAnswerDisplay(ans, qMeta)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </details>

        <div className="ds-card p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[var(--dm-ink)] pb-2 border-b border-[#091F5B]/10">
            <History aria-hidden="true" size={17} /> Tiến trình xử lý ({bundle.timeline?.length || 0})
          </h2>
          {!bundle.timeline || bundle.timeline.length === 0 ? (
            <div className="p-3 rounded-[10px] bg-[var(--dm-canvas)] text-xs text-[var(--dm-muted)]">
              Chưa có cập nhật.
            </div>
          ) : (
            <div className="space-y-2.5">
              {bundle.timeline.map((ev, idx) => (
                <div
                  key={`${ev.event}-${idx}`}
                  className="p-3 rounded-[12px] bg-[var(--dm-canvas)] text-xs flex flex-wrap items-start justify-between gap-3"
                >
                  <div>
                    <div className="font-bold text-[var(--dm-ink)]">{ev.detail || ev.event}</div>
                    {ev.detail && ev.event && String(ev.detail).trim() !== String(ev.event).trim() && (
                      <div className="text-[var(--dm-muted)] mt-0.5">{ev.event}</div>
                    )}
                  </div>
                  <span className="base-mono text-[var(--dm-muted)] shrink-0">
                    {formatDateTime(ev.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </div>
      )}
    </div>
  );
}
