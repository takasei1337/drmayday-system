import { LoaderCircle, Pencil, Send, TriangleAlert } from "lucide-react";
import "./patient.css";
import { useState, useEffect, useCallback } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  authService,
  getStoredUser,
  medicalRecordService,
  patientTrackingService,
} from "../../services";
import { withSource } from "../../utils/navigation";
import { normalizeGender } from "../../utils/filterUtils";
import { Button, CardSkeleton, Select } from "../../components/ui";

function formatDateVi(value) {
  if (!value) return "";
  const text = String(value);
  const parsed = new Date(text.length === 10 ? `${text}T00:00:00` : text);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toLocaleDateString("vi-VN");
}

function resolveOptionText(opt) {
  if (typeof opt === "string" || typeof opt === "number") return String(opt);
  return opt?.option_text || opt?.option_value || opt?.label || opt?.text || "";
}

function resolveOptionKey(opt, idx) {
  if (opt && typeof opt === "object" && opt.id != null) return opt.id;
  return `${resolveOptionText(opt)}-${idx}`;
}

const SEEDED_QUESTION_OPTIONS = {
  ACUTE_SUSPECTED_TRIGGER: ["Thức ăn", "Thuốc", "Nhiễm trùng hô hấp/tiêu hóa", "Côn trùng đốt", "Tiếp xúc / Thời tiết", "Không rõ"],
  "Yếu tố nghi ngờ khởi phát (thức ăn, thuốc, côn trùng, nhiễm trùng...)": ["Thức ăn", "Thuốc", "Nhiễm trùng hô hấp/tiêu hóa", "Côn trùng đốt", "Tiếp xúc / Thời tiết", "Không rõ"],
  ACUTE_ANGIOEDEMA: ["Có", "Không", "Không rõ"],
  "Có kèm phù mạch (sưng môi, mí mắt, mặt, bàn tay/chân) không?": ["Có", "Không", "Không rõ"],
  INFECTION_SIGN: ["Có", "Không"],
  "Có dấu hiệu nhiễm trùng gần đây (sốt, viêm họng, rối loạn tiêu hóa)?": ["Có", "Không"],
  CHRONIC_FREQUENCY: ["Hàng ngày", "4-6 ngày/tuần", "2-3 ngày/tuần", "Dưới 2 ngày/tuần"],
  "Tần suất xuất hiện sẩn phù trong tuần": ["Hàng ngày", "4-6 ngày/tuần", "2-3 ngày/tuần", "Dưới 2 ngày/tuần"],
  CHRONIC_WHEAL_DURATION: ["Dưới 1 giờ", "1 - 24 giờ", "Trên 24 giờ (nghi viêm mạch)"],
  "Mỗi nốt sẩn phù tồn tại bao lâu thì lặn hoàn toàn?": ["Dưới 1 giờ", "1 - 24 giờ", "Trên 24 giờ (nghi viêm mạch)"],
  CHRONIC_INDUCIBLE_TRIGGER: ["Vẽ nổi da (gãi/ma sát)", "Lạnh", "Nhiệt/Cholinergic", "Tì đè muộn", "Ánh sáng mặt trời", "Nước", "Không có (Tự phát CSU)"],
  "Có xuất hiện khi gặp kích thích vật lý (gãi, lạnh, nóng, ánh nắng, tì đè, vận động)?": ["Vẽ nổi da (gãi/ma sát)", "Lạnh", "Nhiệt/Cholinergic", "Tì đè muộn", "Ánh sáng mặt trời", "Nước", "Không có (Tự phát CSU)"],
  PRIOR_ANTIHISTAMINE: ["Chưa điều trị", "Liều chuẩn có đáp ứng", "Tăng liều gấp 2-4 lần mới đỡ", "Không đáp ứng"],
  "Đã từng điều trị bằng thuốc kháng Histamin H1 chưa? Đáp ứng thế nào?": ["Chưa điều trị", "Liều chuẩn có đáp ứng", "Tăng liều gấp 2-4 lần mới đỡ", "Không đáp ứng"],
  THYROID_AUTOIMMUNE: ["Có", "Không", "Chưa từng tầm soát"],
  "Tiền sử bệnh lý tuyến giáp hoặc bệnh tự miễn?": ["Có", "Không", "Chưa từng tầm soát"],
  FOLLOWUP_MED_ADHERENCE: ["Uống đều đúng chỉ định", "Quên vài ngày", "Tự ý ngưng thuốc"],
  "Mức độ tuân thủ đơn thuốc trong đợt vừa qua": ["Uống đều đúng chỉ định", "Quên vài ngày", "Tự ý ngưng thuốc"],
  FOLLOWUP_SYMPTOM_CHANGE: ["Hết hoàn toàn", "Giảm rõ rệt", "Giảm ít", "Không đổi", "Nặng hơn"],
  "Triệu chứng hiện tại so với lần khám trước": ["Hết hoàn toàn", "Giảm rõ rệt", "Giảm ít", "Không đổi", "Nặng hơn"],
};

function hydrateTemplateOptions(detail, classifyFallback) {
  if (!detail || !Array.isArray(detail.sections)) return detail;
  const fallbackSections = Array.isArray(classifyFallback?.sections)
    ? classifyFallback.sections
    : [];
  const fallbackByText = new Map();
  for (const fSec of fallbackSections) {
    for (const fq of fSec?.questions || []) {
      const key = String(fq?.question_text || "").trim();
      if (key && Array.isArray(fq?.options) && fq.options.length > 0) {
        fallbackByText.set(key, fq.options);
      }
    }
  }

  return {
    ...detail,
    sections: detail.sections.map((sec, sIdx) => ({
      ...sec,
      questions: (sec.questions || []).map((q, qIdx) => {
        const currentOpts = Array.isArray(q.options) ? q.options : [];
        const hasValidLabels =
          currentOpts.length > 0 &&
          currentOpts.some((o) => resolveOptionText(o).trim() !== "");
        if (hasValidLabels) return q;

        const qKey = String(q.question_id || "").trim();
        const qText = String(q.question_text || "").trim();
        const positionalOpts =
          fallbackSections[sIdx]?.questions?.[qIdx]?.options;
        const textMatchedOpts = fallbackByText.get(qText);
        const seededOpts =
          SEEDED_QUESTION_OPTIONS[qKey] || SEEDED_QUESTION_OPTIONS[qText];
        const rawFallback =
          (Array.isArray(textMatchedOpts) && textMatchedOpts.some((o) => resolveOptionText(o).trim() !== "")
            ? textMatchedOpts
            : Array.isArray(positionalOpts) && positionalOpts.some((o) => resolveOptionText(o).trim() !== "")
              ? positionalOpts
              : seededOpts || null);

        if (!rawFallback) return q;
        return {
          ...q,
          options: rawFallback.map((item, idx) => {
            const text = resolveOptionText(item);
            if (item && typeof item === "object") {
              return {
                ...item,
                id: String(item.id ?? currentOpts[idx]?.id ?? idx + 1),
                option_text: text,
                option_value: item.option_value || text,
              };
            }
            return {
              id: String(currentOpts[idx]?.id ?? idx + 1),
              option_text: text,
              option_value: text,
            };
          }),
        };
      }),
    })),
  };
}

function formatGenderVi(raw) {
  const normalized = normalizeGender(raw);
  if (normalized === "male") return "Nam";
  if (normalized === "female") return "Nữ";
  return "";
}

export default function ScreeningForm({ readOnly = false, embedded = false, recordId: recordIdProp = null }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const createNew = !embedded && params.get("mode") === "new";
  // Trạng thái bệnh nhân: 'loading' | 'routine' (đã có hồ sơ) | 'baseline' (chưa sàng lọc lần đầu)
  const [patientState, setPatientState] = useState("loading");
  const extractRecordId = (rec) => {
    if (!rec) return null;
    return rec.medical_record_id || rec.ma_ho_so || rec.id || null;
  };

  const extractRecordCode = (rec) => {
    if (!rec) return "";
    if (rec.record_code) return String(rec.record_code);
    const id = extractRecordId(rec);
    return id ? `HS-${id}` : "";
  };

  // Dữ liệu định danh (tuyệt đối không hiển thị hoặc thu thập mã HIS với bệnh nhân)
  const [patientProfile, setPatientProfile] = useState({});

  // ====== 1. DÀNH CHO BỆNH NHÂN ĐÃ SÀNG LỌC (Khảo sát UCT định kỳ) ======
  const [uct1, setUct1] = useState(null); // 0 - 4
  const [uct2, setUct2] = useState(null); // 0 - 4
  const [uct3, setUct3] = useState(null); // 0 - 4
  const [uct4, setUct4] = useState(null); // 0 - 4
  const [submittingUct, setSubmittingUct] = useState(false);
  const [uctHistory, setUctHistory] = useState([]);

  const mapUctRows = (rows) =>
    (Array.isArray(rows) ? rows : []).map((item) => {
      const score = Number(item.score_uct ?? 0);
      return {
        id: item.id,
        date: item.created_at ? new Date(item.created_at).toLocaleDateString("vi-VN") : "—",
        score,
        evaluation: score >= 12 ? "Kiểm soát tốt" : "Chưa kiểm soát tốt",
        doctorNotes: item.doctor_notes || "Chưa có ghi chú",
      };
    });

  const firstMissing = [uct1, uct2, uct3, uct4].indexOf(null);
  const currentUctScore = firstMissing === -1 ? uct1 + uct2 + uct3 + uct4 : null;

  // ====== 2. DÀNH CHO BỆNH NHÂN MỚI (Wizard Sàng Lọc Ban Đầu - Dynamic API) ======
  const [currentStep, setCurrentStep] = useState(1);
  const [submittingBaseline, setSubmittingBaseline] = useState(false);
  const [classifying, setClassifying] = useState(false);

  // Câu hỏi phân loại động từ GET /api/v1/medical_records/classify-questions
  const [classifyQuestions, setClassifyQuestions] = useState([]);
  const [classifyLoading, setClassifyLoading] = useState(false);
  const [classifyError, setClassifyError] = useState("");
  const [classifyAnswers, setClassifyAnswers] = useState({}); // { [question_id]: option_value }
  const [classifiedResult, setClassifiedResult] = useState(null); // { template_id, template_name }

  // Biểu mẫu chi tiết theo template sau phân loại (GET /api/v1/templates/:id)
  const [templateDetail, setTemplateDetail] = useState(null);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateError, setTemplateError] = useState("");
  const [templateAnswers, setTemplateAnswers] = useState({}); // { [question_id]: string | string[] }

  const [triggerNotes, setTriggerNotes] = useState("");
  const [redFlags, setRedFlags] = useState({
    breathing: false,
    throat: false,
    dizziness: false,
    stomach: false,
  });

  const [serverAlert,setServerAlert] = useState(false);
  const isEmergency = serverAlert || Object.values(redFlags).some((v) => v === true);

  const loadClassifyQuestions = useCallback(async (signal) => {
    setClassifyLoading(true);
    setClassifyError("");
    try {
      const questions = await medicalRecordService.getClassifyQuestions({
        silent: true,
        signal,
      });
      if (signal?.aborted) return;
      setClassifyQuestions(questions);
      setClassifyAnswers((prev) => {
        const next = { ...prev };
        for (const q of questions) {
          if (next[q.question_id]) {
            const stillValid = q.options.some((opt) => opt.option_value === next[q.question_id]);
            if (!stillValid) delete next[q.question_id];
          }
        }
        return next;
      });
    } catch (err) {
      if (err?.code === "ERR_CANCELED" || signal?.aborted) return;
      setClassifyQuestions([]);
      setClassifyError(err.message || "Không tải được câu hỏi phân loại.");
    } finally {
      if (!signal?.aborted) setClassifyLoading(false);
    }
  }, []);

  const loadTemplateDetail = useCallback(async (templateId, classifyFallback = null) => {
    if (!templateId) return;
    setTemplateLoading(true);
    setTemplateError("");
    try {
      const detail = await medicalRecordService.getTemplateDetail(templateId, { silent: true });
      setTemplateDetail(hydrateTemplateOptions(detail, classifyFallback));
    } catch (err) {
      setTemplateDetail(null);
      setTemplateError(err.message || "Không thể tải chi tiết biểu mẫu khám lâm sàng.");
    } finally {
      setTemplateLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    async function checkState() {
      try {
        const targetRecordId = recordIdProp || null;
        const [profRes, uctList] = await Promise.all([
          authService.getProfile({ silent: true, signal: controller.signal }).catch(() => ({ data: {} })),

          createNew || !recordIdProp
            ? []
            : patientTrackingService.getUctSurveys(
                targetRecordId ? { medical_record_id: targetRecordId } : {},
                { silent: true, signal: controller.signal }
              ),
        ]);

        if (controller.signal.aborted) return;
        const scopedUct = targetRecordId
          ? (Array.isArray(uctList) ? uctList : []).filter(
              (x) =>
                x.medical_record_id == null ||
                Number(x.medical_record_id) === Number(targetRecordId)
            )
          : uctList;
        setUctHistory(mapUctRows(scopedUct));

        const stored = getStoredUser();
        const prof = profRes.data || {};
        setPatientProfile({ ...stored, ...prof });

        setPatientState(createNew ? "baseline" : "routine");
      } catch {
        if (!controller.signal.aborted) setPatientState("error");
      }
    }

    checkState();
    return () => controller.abort();
  }, [createNew, recordIdProp]);

  useEffect(() => {
    if (patientState !== "baseline") return undefined;
    const controller = new AbortController();
    loadClassifyQuestions(controller.signal);
    return () => controller.abort();
  }, [patientState, loadClassifyQuestions]);

  // Gửi bài khảo sát UCT định kỳ
  const handleSubmitUct = async (e) => {
    e.preventDefault();
    if (!recordIdProp || readOnly || submittingUct || firstMissing !== -1) return;
    setSubmittingUct(true);
    try {
      const targetId = recordIdProp;
      const savedUct = await patientTrackingService.submitUctSurvey({
        ...(targetId ? { medical_record_id: Number(targetId) } : {}),
        score_uct: currentUctScore,
        answers: { uct1, uct2, uct3, uct4 },
      });
      setUct1(null);
      setUct2(null);
      setUct3(null);
      setUct4(null);
      const uctList = await patientTrackingService
        .getUctSurveys(targetId ? { medical_record_id: targetId } : {}, { silent: true })
        .catch(() => null);
      if (uctList) {
        const scoped = targetId
          ? uctList.filter(
              (x) =>
                x.medical_record_id == null ||
                Number(x.medical_record_id) === Number(targetId),
            )
          : uctList;
        const mapped = mapUctRows(scoped);
        if (savedUct?.id && !mapped.some((m) => m.id === savedUct.id)) {
          setUctHistory([...mapUctRows([savedUct]), ...mapped]);
        } else {
          setUctHistory(mapped);
        }
      } else if (savedUct) {
        setUctHistory((prev) => [...mapUctRows([savedUct]), ...prev]);
      } else {
        toast.error("Chưa tải lại được lịch sử khảo sát.");
      }
      toast.success("Đã lưu khảo sát UCT");
    } catch (err) {
      toast.error(err.message || "Không thể lưu kết quả khảo sát UCT");
    } finally {
      setSubmittingUct(false);
    }
  };

  const handleSelectClassifyAnswer = (questionId, optionValue) => {
    setClassifyAnswers((prev) => ({ ...prev, [questionId]: optionValue }));
    setClassifiedResult(null);
  };

  const handleClassifyAndNext = async () => {
    if (isEmergency) return;
    if (classifyQuestions.length === 0) {
      toast.error("Chưa có câu hỏi phân loại từ hệ thống. Vui lòng tải lại.");
      return;
    }

    const unanswered = classifyQuestions.filter((q) => !classifyAnswers[q.question_id]);
    if (unanswered.length > 0) {
      toast.error("Vui lòng trả lời đầy đủ tất cả câu hỏi phân loại lâm sàng.");
      return;
    }

    const answersPayload = classifyQuestions.map((q) => ({
      question_id: q.question_id,
      option_value: classifyAnswers[q.question_id],
    }));

    setClassifying(true);
    try {
      const result = await medicalRecordService.classifyMedicalRecord(answersPayload);
      if (!result || !result.template_id) {
        toast.error("Hệ thống chưa xác định được mẫu bệnh án phù hợp.");
        return;
      }
      setClassifiedResult(result);
      setTemplateAnswers({});
      setCurrentStep(3);
      await loadTemplateDetail(result.template_id, result);
    } catch {
      // Error toast handled by interceptor
    } finally {
      setClassifying(false);
    }
  };

  const handleToggleMultiAnswer = (questionId, optionLabel) => {
    setTemplateAnswers((prev) => {
      const current = Array.isArray(prev[questionId]) ? prev[questionId] : [];
      const next = current.includes(optionLabel)
        ? current.filter((v) => v !== optionLabel)
        : [...current, optionLabel];
      return { ...prev, [questionId]: next };
    });
  };

  // Gửi wizard phân loại ban đầu
  const handleSubmitBaseline = async (e) => {
    e.preventDefault();

    if (isEmergency || templateLoading || templateError || !templateDetail) return;
    if (!classifiedResult?.template_id) {
      toast.error("Vui lòng thực hiện bước phân loại bệnh án trước.");
      setCurrentStep(2);
      return;
    }

    const patientSections = Array.isArray(templateDetail?.sections)
      ? templateDetail.sections
      : [];
    const patientQuestions = patientSections.flatMap((sec) =>
      (sec.questions || []).filter((q) =>
        ["patient", "both", "patdoc"].includes(String(sec.filled_by || "patient").toLowerCase())
      )
    );

    for (const q of patientQuestions) {
      if (String(q.is_required) === "1") {
        const val = templateAnswers[q.question_id];
        const hasVal = Array.isArray(val) ? val.length > 0 : String(val ?? "").trim() !== "";
        if (!hasVal) {
          toast.error(`Vui lòng trả lời câu hỏi bắt buộc: ${q.question_text}`);
          return;
        }
      }
    }

    setSubmittingBaseline(true);

    try {
      const screening = await patientTrackingService.submitRedFlagScreening({
        co_kho_tho_kho_khe_nghen_hong: redFlags.breathing,
        co_sung_moi_luoi_co_hong: redFlags.throat,
        co_chong_mat_tuc_nguc_sap_ngat: redFlags.dizziness,
        co_dau_bung_non_lien_tuc: redFlags.stomach,
      });

      if (screening?.has_red_flag === true || screening?.has_red_flag === "true") {
        setCurrentStep(2);
        setServerAlert(true);
        return;
      }

      // Build structured answers matching Backend _validateAndResolveAnswers schema
      const formattedAnswers = [];
      for (const q of patientQuestions) {
        const rawVal = templateAnswers[q.question_id];
        if (rawVal === undefined || rawVal === null || rawVal === "") continue;
        const qType = String(q.type_question || "").toLowerCase();

        if (Array.isArray(rawVal)) {
          if (rawVal.length === 0) continue;
          formattedAnswers.push({
            question_id: String(q.question_id),
            answer_text: rawVal.join(", "),
            answer_value: { values: rawVal },
          });
        } else if (["radio", "select"].includes(qType) && Array.isArray(q.options) && q.options.length > 0) {
          const matchedOpt = q.options.find(
            (opt) =>
              resolveOptionText(opt) === rawVal ||
              opt?.option_value === rawVal ||
              String(opt?.id) === String(rawVal)
          );
          if (matchedOpt) {
            formattedAnswers.push({
              question_id: String(q.question_id),
              ...(matchedOpt?.id != null && Number.isFinite(Number(matchedOpt.id))
                ? { question_option_id: Number(matchedOpt.id) }
                : {}),
              answer_text: resolveOptionText(matchedOpt) || String(rawVal),
            });
          } else {
            formattedAnswers.push({
              question_id: String(q.question_id),
              answer_text: String(rawVal),
            });
          }
        } else {
          formattedAnswers.push({
            question_id: String(q.question_id),
            answer_text: String(rawVal),
          });
        }
      }

      const templateId = classifiedResult.template_id;
      const suggestedRaw = String(classifiedResult.suggested_type || "").toUpperCase();
      const loaiBenhAn =
        suggestedRaw === "MAN" || suggestedRaw === "CAP"
          ? suggestedRaw
          : templateId.toUpperCase().includes("ACUTE")
            ? "CAP"
            : "MAN";
      const symptomSummary = [
        triggerNotes.trim() ? `Yếu tố nghi ngờ: ${triggerNotes.trim()}` : null,
        ...Object.values(classifyAnswers)
          .map((v) => (Array.isArray(v) ? v.join(", ") : v))
          .filter(Boolean),
      ]
        .filter(Boolean)
        .join(" • ");

      const createPayload = {
        template_id: templateId,
        loai_benh_an: loaiBenhAn,
        classification_id: classifiedResult.classification_id || undefined,
        chan_doan_ban_dau_phong_kham: classifiedResult.template_name || "Sàng lọc lâm sàng ban đầu",
        trieu_chung_chinh: symptomSummary || undefined,
      };
      if (formattedAnswers.length > 0) {
        createPayload.answers = formattedAnswers;
      }

      const created = await medicalRecordService.createRecord(createPayload);
      const createdId = extractRecordId(created);
      if (!createdId) throw new Error("Không xác nhận được mã hồ sơ. Hãy kiểm tra Hồ sơ khám trước khi gửi lại.");
      toast.success(created.status === "pending" ? "Hồ sơ đã vào hàng chờ tiếp nhận." : "Đã tạo hồ sơ " + extractRecordCode(created));
      navigate("/patient/records/" + createdId, { replace:true });
    } catch (err) {
      toast.error(err.message || "Không thể gửi phiếu khảo sát. Vui lòng thử lại.");
    } finally {
      setSubmittingBaseline(false);
    }
  };

  if (!embedded && !createNew) return <Navigate replace to="/patient/records" />;
  if (patientState === "error") return <button className="base-btn base-btn-secondary base-btn-md min-h-[44px] max-w-full !whitespace-normal" onClick={() => window.location.reload()}>Không tải được dữ liệu. Thử lại</button>;
  if (patientState === "loading") {
    return (
      <div className="max-w-4xl mx-auto">
        <CardSkeleton count={3} />
      </div>
    );
  }

  // ==========================================================
  // GIAO DIỆN 1: BỆNH NHÂN ĐÃ SÀNG LỌC (Khảo sát định kỳ trước khám)
  // ==========================================================
  if (patientState === "routine") {
    return (
      <div className="pt-care pt-uct space-y-5">
        {/* Khối chính: Bảng trắc nghiệm UCT chuẩn quốc tế (0-16đ) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {readOnly ? <p className="lg:col-span-7 ds-card p-5">Chỉ có thể gửi khảo sát khi hồ sơ đang được điều trị.</p> :
          <form
            onSubmit={handleSubmitUct}
            className="lg:col-span-7 ds-card p-5 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--base-border-opaque)]">
              <h2 className="text-sm font-semibold text-gray-900">
                Thang điểm kiểm soát mày đay (UCT)
              </h2>
              <div className="text-right">
                <span className="text-xs text-slate-500 block base-mono">Điểm tạm tính</span>
                <span
                  className={`text-base font-bold base-mono ${
                    currentUctScore == null ? "text-gray-600" : currentUctScore >= 12 ? "text-emerald-600" : "text-amber-600"
                  }`}
                >
                  {currentUctScore ?? "—"} / 16
                </span>
              </div>
            </div>

            {/* Câu 1 */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-900 block leading-snug">
                1. Mức độ xuất hiện triệu chứng (sẩn phù, ngứa) trong 4 tuần qua?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { val: 0, text: "Rất nhiều (hằng ngày)" },
                  { val: 1, text: "Nhiều (vài ngày/tuần)" },
                  { val: 2, text: "Trung bình" },
                  { val: 3, text: "Hiếm khi xuất hiện" },
                  { val: 4, text: "Hoàn toàn không có" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    disabled={submittingUct}
                    id={opt.val === 0 ? "uct-1" : undefined}
                    aria-pressed={uct1 === opt.val}
                    onClick={() => setUct1(opt.val)}
                    className={`p-2.5 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                      uct1 === opt.val
                        ? "bg-[var(--base-brand-primary-50)] text-[var(--base-brand-navy)] border-[var(--base-brand-navy)] font-bold"
                        : "bg-white text-gray-700 border-[var(--base-border-opaque)] hover:bg-gray-50 font-medium"
                    }`}
                  >
                    {opt.text}
                  </button>
                ))}
              </div>
            </div>

            {/* Câu 2 */}
            <div className="space-y-1.5 pt-2 border-t border-gray-100">
              <label className="text-xs font-semibold text-gray-900 block leading-snug">
                2. Bệnh làm giảm chất lượng cuộc sống (giấc ngủ, công việc) ở mức nào?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { val: 0, text: "Ảnh hưởng rất nặng" },
                  { val: 1, text: "Ảnh hưởng nhiều" },
                  { val: 2, text: "Ảnh hưởng vừa phải" },
                  { val: 3, text: "Ảnh hưởng rất nhẹ" },
                  { val: 4, text: "Hoàn toàn không ảnh hưởng" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    disabled={submittingUct}
                    id={opt.val === 0 ? "uct-2" : undefined}
                    aria-pressed={uct2 === opt.val}
                    onClick={() => setUct2(opt.val)}
                    className={`p-2.5 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                      uct2 === opt.val
                        ? "bg-[var(--base-brand-primary-50)] text-[var(--base-brand-navy)] border-[var(--base-brand-navy)] font-bold"
                        : "bg-white text-gray-700 border-[var(--base-border-opaque)] hover:bg-gray-50 font-medium"
                    }`}
                  >
                    {opt.text}
                  </button>
                ))}
              </div>
            </div>

            {/* Câu 3 */}
            <div className="space-y-1.5 pt-2 border-t border-gray-100">
              <label className="text-xs font-semibold text-gray-900 block leading-snug">
                3. Việc dùng thuốc có kiểm soát được các cơn sẩn ngứa không?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { val: 0, text: "Hoàn toàn không kiểm soát" },
                  { val: 1, text: "Chỉ giảm một phần nhỏ" },
                  { val: 2, text: "Kiểm soát được phân nửa" },
                  { val: 3, text: "Kiểm soát tốt gần hết" },
                  { val: 4, text: "Khống chế hoàn toàn triệu chứng" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    disabled={submittingUct}
                    id={opt.val === 0 ? "uct-3" : undefined}
                    aria-pressed={uct3 === opt.val}
                    onClick={() => setUct3(opt.val)}
                    className={`p-2.5 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                      uct3 === opt.val
                        ? "bg-[var(--base-brand-primary-50)] text-[var(--base-brand-navy)] border-[var(--base-brand-navy)] font-bold"
                        : "bg-white text-gray-700 border-[var(--base-border-opaque)] hover:bg-gray-50 font-medium"
                    }`}
                  >
                    {opt.text}
                  </button>
                ))}
              </div>
            </div>

            {/* Câu 4 */}
            <div className="space-y-1.5 pt-2 border-t border-gray-100">
              <label className="text-xs font-semibold text-gray-900 block leading-snug">
                4. Nhìn chung, bạn tự đánh giá mức độ kiểm soát bệnh mày đay ra sao?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { val: 0, text: "Chưa kiểm soát được" },
                  { val: 1, text: "Kiểm soát kém" },
                  { val: 2, text: "Kiểm soát tạm ổn" },
                  { val: 3, text: "Kiểm soát tốt" },
                  { val: 4, text: "Hoàn toàn bình thường" },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    disabled={submittingUct}
                    id={opt.val === 0 ? "uct-4" : undefined}
                    aria-pressed={uct4 === opt.val}
                    onClick={() => setUct4(opt.val)}
                    className={`p-2.5 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                      uct4 === opt.val
                        ? "bg-[var(--base-brand-primary-50)] text-[var(--base-brand-navy)] border-[var(--base-brand-navy)] font-bold"
                        : "bg-white text-gray-700 border-[var(--base-border-opaque)] hover:bg-gray-50 font-medium"
                    }`}
                  >
                    {opt.text}
                  </button>
                ))}
              </div>
            </div>

            {firstMissing !== -1 && <button className="text-sm underline text-[var(--base-brand-navy)]" type="button"
              onClick={() => document.getElementById("uct-" + (firstMissing + 1))?.focus()}>
              Trả lời câu {firstMissing + 1} để hoàn tất đánh giá
            </button>}
            <button
              type="submit"
              disabled={submittingUct || firstMissing !== -1}
              className="base-btn base-btn-primary base-btn-md w-full font-semibold cursor-pointer mt-3"
            >
              {submittingUct ? (
                <LoaderCircle aria-hidden="true" size={18} className="v2-spinner" />
              ) : (
                <Send aria-hidden="true" size={18} />
              )}
              <span>{submittingUct ? "Đang gửi kết quả..." : "Lưu đánh giá UCT"}</span>
            </button>
          </form>}

          {/* Cột phải: Lịch sử khảo sát & Ý nghĩa thang điểm */}
          <div className="lg:col-span-5 space-y-4">
            {/* Thẻ chuẩn lâm sàng */}
            <div className="ds-card p-5 space-y-3">
              <h3 className="text-sm font-semibold text-gray-900 pb-2 border-b border-[var(--base-border-opaque)]">
                Ý nghĩa điểm UCT
              </h3>
              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-2xl bg-emerald-50/80 border border-emerald-200/80">
                  <div className="font-semibold text-emerald-800">12 – 16 điểm: Kiểm soát tốt</div>
                  <p className="text-xs text-emerald-700 mt-0.5">
                    Phác đồ hiện tại đáp ứng tốt, triệu chứng đã được ức chế ổn định.
                  </p>
                </div>
                <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200/80">
                  <div className="font-semibold text-amber-800">Dưới 12 điểm: Chưa kiểm soát tốt</div>
                  <p className="text-xs text-amber-700 mt-0.5">
                    Bác sĩ sẽ xem xét tăng bậc điều trị hoặc phối hợp thuốc trong lần tái khám tới.
                  </p>
                </div>
              </div>
            </div>

            {/* Bảng lịch sử các đợt khảo sát cũ */}
            <div className="ds-card p-5">
              <h3 className="text-sm font-semibold text-gray-900 pb-2 border-b border-[var(--base-border-opaque)] mb-3">
                Lịch sử khảo sát
              </h3>
              <div className="space-y-2.5">
                {uctHistory.length === 0 ? (
                  <p className="text-xs text-gray-500 italic">
                    Chưa có lịch sử khảo sát UCT nào.
                  </p>
                ) : (
                  uctHistory.map((item, idx) => (
                    <div key={item.id || idx} className="p-3 rounded-2xl bg-gray-50 border border-[var(--base-border-opaque)] text-xs">
                      <div className="flex items-center justify-between font-semibold mb-1">
                        <span className="text-gray-900 base-mono">{item.date}</span>
                        <span
                          className={`base-mono px-2.5 py-0.5 rounded-full text-xs font-bold ${
                            item.score >= 12
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : "bg-amber-100 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {item.score}/16 điểm • {item.evaluation}
                        </span>
                      </div>
                      <p className="text-xs text-gray-600">{item.doctorNotes}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================================
  // GIAO DIỆN 2: BỆNH NHÂN MỚI (Wizard Sàng Lọc Ban Đầu)
  // ==========================================================
  return (
    <div className="pt-care pt-intake w-full max-w-4xl mx-auto space-y-5">
      <div className="pt-title">
        <h1>Tạo hồ sơ khám</h1>
      </div>
      {/* Tabs tiến trình 3 bước */}
      <div className="pt-steps">
        {[
          { step: 1, title: "1. Thông tin cá nhân" },
          { step: 2, title: "2. Phân loại" },
          { step: 3, title: "3. Hoàn tất" },
        ].map((item) => (
          <button
            key={item.step} disabled={item.step >= currentStep} aria-current={currentStep === item.step ? "step" : undefined}
            type="button"
            onClick={() => {
              if (item.step < currentStep) setCurrentStep(item.step);
            }}
            className={`px-4 py-2 rounded-full text-xs font-semibold ds-transition cursor-pointer ${
              currentStep === item.step
                ? "bg-white text-[var(--dm-ink)] shadow-sm"
                : item.step < currentStep
                  ? "text-[var(--dm-ink)] hover:bg-white/60"
                  : "text-[#334155] hover:bg-white/40"
            }`}
          >
            {item.title}
          </button>
        ))}
      </div>

      {/* Cảnh báo đỏ nếu có dấu hiệu nguy hiểm */}
      {isEmergency && (
        <div role="alert" className="bg-rose-50 border border-rose-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-rose-800">
            <TriangleAlert aria-hidden="true" size={18} />
            <div>
              <strong className="text-xs font-bold block">
                Phát hiện dấu hiệu báo động đỏ
              </strong>
              <p className="text-xs text-rose-700 mt-0.5">
                Có triệu chứng nghi ngờ phản vệ. Hãy dừng điền phiếu và bấm gọi cấp cứu 115 ngay.
              </p>
            </div>
          </div>
          <a
            href="tel:115"
            className="base-btn base-btn-danger base-btn-sm shrink-0"
          >
            Gọi 115 ngay
          </a>
        </div>
      )}

      {/* Form Wizard */}
      <div className="ds-card p-5">
        {/* Bước 1: Xác nhận thông tin cá nhân (chỉ đọc từ hồ sơ bệnh nhân) */}
        {currentStep === 1 && (() => {
          const displayName = patientProfile.full_name?.trim() || "";
          const displayPhone = patientProfile.phone?.trim() || "";
          const displayGender = formatGenderVi(patientProfile.gender);
          const displayDob =
            formatDateVi(patientProfile.date_of_birth) ||
            (patientProfile.year_of_birth ? String(patientProfile.year_of_birth) : "");
          const displayBhyt = patientProfile.health_insurance_number?.trim() || "";
          const displayBhytExp = formatDateVi(patientProfile.health_insurance_validate);
          const kinName = patientProfile.next_of_kin_name?.trim() || "";
          const kinPhone = patientProfile.next_of_kin_phone?.trim() || "";
          const displayAddress = [
            patientProfile.hamlet_address,
            patientProfile.commune_address,
            patientProfile.city_address,
          ]
            .map((part) => String(part || "").trim())
            .filter(Boolean)
            .join(", ");

          return (
            <div className="space-y-4">
              <div className="pt-confirm-head">
                <div>
                  <h2>Xác nhận thông tin cá nhân</h2>
                  <p className="pt-confirm-desc">
                    Thông tin dưới đây được lấy tự động từ hồ sơ cá nhân của bạn để gắn vào hồ sơ khám.
                  </p>
                </div>
                <Link
                  to={withSource("/patient/profile", "/patient/screening?mode=new")}
                  className="base-btn base-btn-secondary base-btn-sm shrink-0"
                >
                  <Pencil size={15} aria-hidden="true" />
                  <span>Cập nhật thông tin cá nhân</span>
                </Link>
              </div>

              <dl className="pt-profile-confirm">
                <div>
                  <dt>Họ và tên</dt>
                  <dd className={displayName ? "" : "is-empty"}>
                    {displayName || "Chưa cập nhật"}
                  </dd>
                </div>
                <div>
                  <dt>Số điện thoại</dt>
                  <dd className={`base-mono${displayPhone ? "" : " is-empty"}`}>
                    {displayPhone || "Chưa cập nhật"}
                  </dd>
                </div>
                <div>
                  <dt>Giới tính</dt>
                  <dd className={displayGender ? "" : "is-empty"}>
                    {displayGender || "Chưa cập nhật"}
                  </dd>
                </div>
                <div>
                  <dt>Ngày sinh</dt>
                  <dd className={`base-mono${displayDob ? "" : " is-empty"}`}>
                    {displayDob || "Chưa cập nhật"}
                  </dd>
                </div>
                <div>
                  <dt>Số thẻ BHYT</dt>
                  <dd className={`base-mono${displayBhyt ? "" : " is-empty"}`}>
                    {displayBhyt || "Chưa cập nhật"}
                    {displayBhyt && displayBhytExp && (
                      <span className="pt-confirm-sub">HSD: {displayBhytExp}</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Liên hệ khẩn cấp</dt>
                  <dd className={kinName || kinPhone ? "" : "is-empty"}>
                    {kinName || kinPhone ? (
                      <>
                        {kinName && <span>{kinName}</span>}
                        {kinPhone && (
                          <span className={`base-mono${kinName ? " pt-confirm-sub" : ""}`}>
                            {kinPhone}
                          </span>
                        )}
                      </>
                    ) : (
                      "Chưa cập nhật"
                    )}
                  </dd>
                </div>
                <div className="is-wide">
                  <dt>Địa chỉ</dt>
                  <dd className={displayAddress ? "" : "is-empty"}>
                    {displayAddress || "Chưa cập nhật"}
                  </dd>
                </div>
              </dl>

              <div className="pt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (!displayName) {
                      toast.error("Vui lòng cập nhật họ và tên trong Thông tin cá nhân trước.");
                      return;
                    }
                    setCurrentStep(2);
                  }}
                  className="base-btn base-btn-primary base-btn-md font-semibold cursor-pointer"
                >
                  Xác nhận và tiếp tục
                </button>
              </div>
            </div>
          );
        })()}

        {/* Bước 2: Phân loại Cấp / Mạn động từ Backend & Kiểm tra Dấu hiệu Đỏ */}
        {currentStep === 2 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-gray-900">
              Phân loại lâm sàng ban đầu
            </h2>

            {/* Sàng lọc báo động đỏ */}
            <div className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-2">
              <span className="text-xs font-semibold text-amber-900 block">
                Kiểm tra an toàn: Bạn có dấu hiệu nào sau đây không?
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { key: "breathing", text: "Khó thở, thở rít, nghẹn họng" },
                  { key: "throat", text: "Sưng nề nhanh môi, lưỡi, thanh quản" },
                  { key: "dizziness", text: "Chóng mặt, tức ngực, cảm giác sắp ngất" },
                  { key: "stomach", text: "Đau quặn bụng dữ dội, nôn liên tục" },
                ].map((item) => (
                  <label key={item.key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={redFlags[item.key]}
                      onChange={(e) =>
                        setRedFlags({ ...redFlags, [item.key]: e.target.checked })
                      }
                      className="rounded text-rose-600"
                    />
                    <span className="text-gray-800">{item.text}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Câu hỏi phân loại động từ GET /api/v1/medical_records/classify-questions */}
            {classifyLoading ? (
              <CardSkeleton count={2} />
            ) : classifyError ? (
              <div className="p-5 rounded-2xl border border-rose-200 bg-rose-50/60 text-xs text-rose-900 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <strong className="block font-semibold">Không thể tải câu hỏi phân loại</strong>
                  <p className="text-rose-700 mt-0.5">{classifyError}</p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => loadClassifyQuestions()}
                >
                  Thử lại
                </Button>
              </div>
            ) : classifyQuestions.length === 0 ? (
              <div className="p-5 rounded-2xl border border-[var(--base-border-opaque)] bg-gray-50 text-center text-xs text-gray-600 space-y-2">
                <p>Chưa có câu hỏi phân loại. Bạn có thể tải lại để kiểm tra.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => loadClassifyQuestions()}
                >
                  Tải lại câu hỏi
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                {classifyQuestions.map((question, qIndex) => {
                  const selectedVal = classifyAnswers[question.question_id] || "";
                  return (
                    <div key={question.question_id} className="space-y-2">
                      <label className="text-xs font-semibold text-gray-900 block">
                        {qIndex + 1}. {question.question_text} *
                      </label>
                      {question.type_question === "select" ? (
                        <Select aria-label={question.question_text}
                          value={selectedVal}
                          onChange={(e) =>
                            handleSelectClassifyAnswer(question.question_id, e.target.value)
                          }
                        >
                          <option value="">Chọn phương án</option>
                          {question.options.map((opt) => (
                            <option key={opt.id || opt.option_value} value={opt.option_value}>
                              {opt.option_text}
                            </option>
                          ))}
                        </Select>
                      ) : ["text", "textarea", "number", "date"].includes(question.type_question) &&
                        (!question.options || question.options.length === 0) ? (
                        question.type_question === "textarea" ? (
                          <textarea
                            rows={2}
                            value={selectedVal}
                            onChange={(e) =>
                              handleSelectClassifyAnswer(question.question_id, e.target.value)
                            }
                            placeholder="Nhập thông tin trả lời..."
                            className="base-textarea text-sm w-full"
                          />
                        ) : (
                          <input
                            type={question.type_question === "number" ? "number" : question.type_question === "date" ? "date" : "text"}
                            value={selectedVal}
                            onChange={(e) =>
                              handleSelectClassifyAnswer(question.question_id, e.target.value)
                            }
                            placeholder="Nhập thông tin trả lời..."
                            className="base-input text-sm"
                          />
                        )
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {question.options.map((opt) => {
                            const isSelected = selectedVal === opt.option_value;
                            return (
                              <label
                                key={opt.id || opt.option_value}
                                className={`base-selection-card cursor-pointer ${
                                  isSelected ? "is-selected" : ""
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`classify_${question.question_id}`}
                                  value={opt.option_value}
                                  checked={isSelected}
                                  onChange={() =>
                                    handleSelectClassifyAnswer(question.question_id, opt.option_value)
                                  }
                                  className="mt-0.5 h-3.5 w-3.5 text-[var(--dm-ink)] shrink-0"
                                />
                                <div>
                                  <strong className="block text-xs text-[var(--dm-ink)]">
                                    {opt.option_text}
                                  </strong>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="pt-3 flex justify-between">
              <button
                type="button"
                onClick={() => setCurrentStep(1)}
                className="base-btn base-btn-secondary base-btn-md font-semibold cursor-pointer"
              >
                Bước trước
              </button>
              <button
                type="button"
                disabled={isEmergency || classifying || classifyLoading || classifyQuestions.length === 0}
                onClick={handleClassifyAndNext}
                className="base-btn base-btn-primary base-btn-md font-semibold cursor-pointer"
              >
                {classifying && <LoaderCircle aria-hidden="true" size={17} className="v2-spinner" />}
                {classifying ? "Đang phân loại..." : "Tiếp tục"}
              </button>
            </div>
          </div>
        )}

        {/* Bước 3: Biểu mẫu chi tiết theo phân loại & Hoàn tất */}
        {currentStep === 3 && (
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-gray-900">
              Hoàn thiện thông tin lâm sàng &amp; Khởi tạo hồ sơ
            </h2>

            {classifiedResult && (
              <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 text-xs text-blue-900">
                <span>Mẫu hồ sơ </span>
                <strong className="font-semibold">{classifiedResult.template_name}</strong>
              </div>
            )}

            {/* Dynamic Template Sections */}
            {templateLoading ? (
              <CardSkeleton count={2} />
            ) : templateError ? (
              <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/60 text-xs text-amber-900 flex items-center justify-between gap-3">
                <span>{templateError}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => loadTemplateDetail(classifiedResult?.template_id)}
                >
                  Thử lại
                </Button>
              </div>
            ) : (
              Array.isArray(templateDetail?.sections) &&
              templateDetail.sections
                .filter((sec) =>
                  ["patient", "both", "patdoc"].includes(String(sec.filled_by || "patient").toLowerCase())
                )
                .map((sec) => (
                  <div
                    key={sec.section_id || sec.title}
                    className="p-4 rounded-2xl border border-[var(--base-border-opaque)] space-y-3 bg-[var(--base-bg-surface-alt)]"
                  >
                    <h3 className="text-xs font-bold text-[var(--base-brand-navy)] uppercase tracking-wide">
                      {sec.title}
                    </h3>
                    {(sec.questions || []).map((q) => {
                      const qType = String(q.type_question || "").toLowerCase();
                      const val = templateAnswers[q.question_id];
                      return (
                        <div key={q.question_id} className="space-y-1.5">
                          <label className="text-xs font-medium text-gray-800 block">
                            {q.question_text}
                            {String(q.is_required) === "1" ? " *" : ""}
                          </label>
                          {qType === "textarea" ? (
                            <textarea
                              rows={2}
                              value={val || ""}
                              onChange={(e) =>
                                setTemplateAnswers((prev) => ({
                                  ...prev,
                                  [q.question_id]: e.target.value,
                                }))
                              }
                              placeholder={q.placeholder || ""}
                              className="base-textarea text-sm w-full bg-white"
                            />
                          ) : qType === "number" ? (
                            <input
                              type="number"
                              value={val ?? ""}
                              onChange={(e) =>
                                setTemplateAnswers((prev) => ({
                                  ...prev,
                                  [q.question_id]: e.target.value,
                                }))
                              }
                              placeholder={q.placeholder || "Nhập số"}
                              className="base-input text-sm bg-white"
                            />
                          ) : qType === "select" &&
                            (q.options || []).some((opt) => resolveOptionText(opt).trim() !== "") ? (
                            <Select aria-label={q.question_text}
                              value={val || ""}
                              onChange={(e) =>
                                setTemplateAnswers((prev) => ({
                                  ...prev,
                                  [q.question_id]: e.target.value,
                                }))
                              }
                            >
                              <option value="">Chọn phương án</option>
                              {(q.options || [])
                                .filter((opt) => resolveOptionText(opt).trim() !== "")
                                .map((opt, optIdx) => {
                                  const optText = resolveOptionText(opt);
                                  return (
                                    <option key={resolveOptionKey(opt, optIdx)} value={optText}>
                                      {optText}
                                    </option>
                                  );
                                })}
                            </Select>
                          ) : qType === "radio" ? (
                            <div className="flex flex-wrap gap-2">
                              {(q.options || []).map((opt, optIdx) => {
                                const optText = resolveOptionText(opt);
                                return (
                                  <label
                                    key={resolveOptionKey(opt, optIdx)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--base-border-opaque)] bg-white text-xs cursor-pointer"
                                  >
                                    <input
                                      type="radio"
                                      name={`tpl_q_${q.question_id}`}
                                      checked={val === optText}
                                      onChange={() =>
                                        setTemplateAnswers((prev) => ({
                                          ...prev,
                                          [q.question_id]: optText,
                                        }))
                                      }
                                    />
                                    <span>{optText}</span>
                                  </label>
                                );
                              })}
                            </div>
                          ) : ["multi_select", "multiselect", "checkbox"].includes(qType) ? (
                            <div className="flex flex-wrap gap-2">
                              {(q.options || []).map((opt, optIdx) => {
                                const optText = resolveOptionText(opt);
                                const checked = Array.isArray(val) && val.includes(optText);
                                return (
                                  <label
                                    key={resolveOptionKey(opt, optIdx)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--base-border-opaque)] bg-white text-xs cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => handleToggleMultiAnswer(q.question_id, optText)}
                                    />
                                    <span>{optText}</span>
                                  </label>
                                );
                              })}
                            </div>
                          ) : (
                            <input
                              type={qType === "date" ? "date" : "text"}
                              value={val || ""}
                              onChange={(e) =>
                                setTemplateAnswers((prev) => ({
                                  ...prev,
                                  [q.question_id]: e.target.value,
                                }))
                              }
                              placeholder={q.placeholder || ""}
                              className="base-input text-sm bg-white"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))
            )}

            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1">
                Ghi chú thêm yếu tố nghi ngờ khởi phát cơn (nếu có)
              </label>
              <textarea
                rows={2}
                value={triggerNotes}
                onChange={(e) => setTriggerNotes(e.target.value)}
                placeholder="Ví dụ: Nổi nhiều sau khi ăn hải sản, khi trời trở lạnh hoặc khi tắm nước nóng..."
                className="base-textarea text-sm w-full"
              ></textarea>
            </div>

            <div className="pt-3 flex justify-between">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="base-btn base-btn-secondary base-btn-md font-semibold cursor-pointer"
              >
                Bước trước
              </button>
              <button
                type="button"
                disabled={isEmergency || submittingBaseline || templateLoading || Boolean(templateError) || !templateDetail}
                onClick={handleSubmitBaseline}
                className="base-btn base-btn-primary base-btn-md font-semibold cursor-pointer"
              >
                {submittingBaseline && <LoaderCircle aria-hidden="true" size={17} className="v2-spinner" />}
                <span>{submittingBaseline ? "Đang lưu hồ sơ..." : "Hoàn tất sàng lọc"}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
