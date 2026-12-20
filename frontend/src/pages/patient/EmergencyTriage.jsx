import { ArrowRight, CircleCheck, Hospital, Info, TriangleAlert } from "lucide-react";
import { Identity } from "../../ds2/Identity";
import { ArrowLeft, Phone, HeartPulse, Wind, Activity, CircleAlert } from "lucide-react";
import "./patient.css";
import { mapUserRole } from "../../services/apiHelpers";
import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { patientTrackingService } from "../../services";

function makeSessionUuid() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  const hex = Date.now().toString(16).padStart(12, "0").slice(-12);
  return `00000000-0000-4000-8000-${hex}`;
}

export default function EmergencyTriage() {
  const [sessionUuid, setSessionUuid] = useState(() => makeSessionUuid());
  const [answers, setAnswers] = useState({
    airway: null,
    breathing: null,
    circulation: null,
    gastrointestinal: null,
  });

  const [triageDone, setTriageDone] = useState(false);

  const heading = useRef(null);
  useEffect(() => {
    if (triageDone) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [triageDone]);

  const QUESTIONS = [
    {
      id: "airway",
      title: "1. Đường thở và hầu họng",
      desc: "Có dấu hiệu phù môi, sưng lưỡi, nghẹn họng, thay đổi giọng nói (khàn đặc) hoặc cảm giác cổ họng bị thắt lại?",
      icon: Wind,
    },
    {
      id: "breathing",
      title: "2. Hô hấp và phổi",
      desc: "Có khó thở, thở rít (tiếng rít thanh quản), thở khò khè dữ dội, tức ngực hoặc không thể nói hết một câu?",
      icon: HeartPulse,
    },
    {
      id: "circulation",
      title: "3. Tuần hoàn và tri giác",
      desc: "Có cảm giác choáng váng, hoa mắt, tối sầm mặt mày, vã mồ hôi lạnh, tụt huyết áp hoặc ngất xỉu?",
      icon: Activity,
    },
    {
      id: "gastrointestinal",
      title: "4. Tiêu hóa và ổ bụng",
      desc: "Có xuất hiện đau quặn bụng từng cơn dữ dội, buồn nôn hoặc nôn mửa liên tục sau khi nổi mày đay?",
      icon: CircleAlert,
    },
  ];

  const logScreeningToServer = (updatedAnswers, extra = {}) => {
    patientTrackingService
      .submitRedFlagScreening(
        {
          ma_phien_ung_dung: sessionUuid,
          co_sung_moi_luoi_co_hong: Boolean(updatedAnswers.airway),
          co_kho_tho_kho_khe_nghen_hong: Boolean(updatedAnswers.breathing),
          co_chong_mat_tuc_nguc_sap_ngat: Boolean(updatedAnswers.circulation),
          co_dau_bung_non_lien_tuc: Boolean(updatedAnswers.gastrointestinal),
          ...extra,
        },
        { silent: true }
      )
      .catch(() => {});
  };

  const handleSelect = (id, val) => {
    const updated = { ...answers, [id]: val };
    setAnswers(updated);

    // If any answer is yes, trigger red alert immediately (< 30s)
    if (val === true) {
      setTriageDone(true);
      logScreeningToServer(updated, { xac_nhan_muon_goi_cap_cuu: true });
    } else {
      // If all answered no
      const allAnswered = Object.values(updated).every((v) => v !== null);
      if (allAnswered) {
        setTriageDone(true);
        logScreeningToServer(updated);
      }
    }
  };

  const isEmergency = Object.values(answers).some((v) => v === true);

  const handleReset = () => {
    setSessionUuid(makeSessionUuid());
    setAnswers({
      airway: null,
      breathing: null,
      circulation: null,
      gastrointestinal: null,
    });
    setTriageDone(false);
  };

  const { backPath, backLabel } = (() => {
    try {
      const token = localStorage.getItem("token");
      const rawUser = localStorage.getItem("user");
      if (token && rawUser) {
        const parsed = JSON.parse(rawUser);
        const role = mapUserRole(parsed);
        const target = role ? "/" + role : "/login";
        return { backPath: target, backLabel: "Về trang chủ" };
      }
    } catch {
      // fallback to login
    }
    return { backPath: "/login", backLabel: "Về trang đăng nhập" };
  })();

  return (
    <div className="pt-emergency min-h-screen flex flex-col justify-between">
      {/* Top Header */}
      <header className="min-h-16 border-b border-[#091F5B]/10 bg-white px-4 sm:px-6 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link to={backPath} className="flex items-center gap-2 min-h-[44px]">
            <Identity />
          </Link>
          <div className="hidden sm:block text-xs text-[var(--dm-muted)] border-l border-[#091F5B]/15 pl-3">
            <span className="font-bold text-[var(--dm-ink)]">Bệnh viện Da liễu Trung ương</span>

          </div>
        </div>

        <Link
          to={backPath}
          className="min-h-[44px] px-3 rounded-full text-xs font-semibold text-[var(--dm-ink)] hover:bg-[#EEF3FA] flex items-center gap-1.5 ds-transition"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      </header>

      {/* Main Container */}
      <main className="max-w-3xl w-full mx-auto p-4 sm:p-6 my-auto">
        {/* Siren Emergency Alert Banner when Danger Triggered */}
        {triageDone && isEmergency ? (
          <div className="ds-card border-2 border-rose-600 bg-rose-50/70 p-4 sm:p-8 space-y-4 animate-in fade-in duration-200">
            <div className="flex items-start gap-4">
              <div className="h-14 w-14 bg-rose-600 text-white hidden sm:flex items-center justify-center shrink-0 rounded-full">
                <TriangleAlert aria-hidden="true" size={28} />
              </div>
              <div className="flex-1 min-w-0">
                <span className="base-tag base-tag-negative !whitespace-normal !h-auto max-w-full text-xs uppercase tracking-wider font-extrabold rounded">
                  Cảnh báo khẩn cấp
                </span>
                <h1 tabIndex={-1} ref={heading} className="text-xl sm:text-2xl font-extrabold text-rose-900 mt-1.5">
                  Nguy cơ sốc phản vệ đe dọa tính mạng
                </h1>
                <p className="text-xs sm:text-sm text-rose-800 mt-2 leading-relaxed">
                  Ứng dụng chưa gọi cấp cứu cho bạn. Hãy gọi 115 ngay.
                </p>
              </div>
            </div>

            {/* Direct 115 Dial Button */}
            <div className="p-4 bg-white border border-rose-300 space-y-3 rounded-lg">
              <div className="text-center sm:text-left">
                <div className="text-xs font-bold uppercase text-rose-600">Hành động khẩn cấp</div>
                <div className="text-sm font-extrabold text-gray-900 mt-0.5">
                  Gọi cấp cứu 115 ngay hoặc đến cơ sở y tế gần nhất
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-center gap-3 pt-2">
                <a
                  href="tel:115"
                  onClick={() =>
                    logScreeningToServer(answers, {
                      xac_nhan_muon_goi_cap_cuu: true,
                      da_nhan_nut_goi_cap_cuu: true,
                      so_dien_thoai_cap_cuu: "115",
                    })
                  }
                  className="base-btn base-btn-danger w-full sm:w-auto px-3 sm:px-8 py-3.5 text-base font-extrabold justify-center text-center"
                >
                  <Phone size={19} aria-hidden="true" />
                  <span>Gọi 115</span>
                </a>

                <a
                  href="tel:19006951"
                  className="base-btn base-btn-secondary w-full sm:w-auto px-6 py-3.5 text-xs font-bold justify-center"
                >
                  <Hospital aria-hidden="true" size={18} />
                  <span>Bệnh viện · 1900 6951</span>
                </a>
              </div>
            </div>

            {/* First-aid Immediate Instructions */}
            <div className="bg-rose-100/60 p-4 border border-rose-200 text-xs text-rose-950 space-y-2 rounded-lg">
              <strong className="block font-bold uppercase text-rose-900 flex items-center gap-2">
                <Info aria-hidden="true" size={18} />
                <span>HƯỚNG DẪN XỬ TRÍ TẠI CHỖ TRONG KHI CHỜ ĐỘI CẤP CỨU:</span>
              </strong>
              <ul className="list-disc list-inside space-y-1.5 pl-1 leading-relaxed">
                <li><strong>Nằm yên tại chỗ:</strong> Đặt bệnh nhân nằm đầu bằng, kê cao hai chân (tư thế Trendelenburg). Nếu khó thở hoặc nôn, cho nằm nghiêng sang một bên.</li>
                <li><strong>KHÔNG ngồi dậy đột ngột:</strong> Việc đứng hoặc ngồi đột ngột khi tụt huyết áp có thể gây ngừng tuần hoàn tim.</li>
                <li><strong>Dùng bút tiêm Adrenaline tự động (EpiPen):</strong> Nếu bệnh nhân đã được bác sĩ kê đơn bút tiêm Epinephrine trước đó, hãy tiêm bắp ngay vào mặt trước ngoài đùi.</li>
                <li><strong>Không cho ăn, uống bất kỳ thứ gì</strong> qua đường miệng khi đang nghẹn họng hoặc khó thở.</li>
              </ul>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={handleReset}
                className="min-h-11 text-sm text-gray-600 hover:text-gray-800 underline cursor-pointer"
              >
                Làm lại sàng lọc
              </button>
            </div>
          </div>
        ) : triageDone && !isEmergency ? (
          /* Safe Result Card */
          <div className="ds-card p-8 text-center space-y-5 animate-in fade-in duration-200">
            <div className="h-16 w-16 bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto rounded-full">
              <CircleCheck aria-hidden="true" size={28} />
            </div>

            <div>
              <h1 tabIndex={-1} ref={heading} className="text-xl font-bold text-gray-900 mt-2">
                Chưa ghi nhận dấu hiệu báo động qua câu trả lời
              </h1>
              <p className="text-xs text-gray-600 max-w-lg mx-auto mt-2 leading-relaxed">
                Kết quả sàng lọc không thay thế chẩn đoán của bác sĩ.
              </p>
            </div>

            <div className="p-4 bg-gray-50 border border-gray-200 text-xs text-gray-600 max-w-lg mx-auto text-left space-y-1 rounded-lg">
              <strong className="text-gray-900 block mb-1">Lưu ý quan trọng:</strong>
              <p>Nếu trong những giờ tới bạn cảm thấy sưng họng, nghẹn thở hoặc chóng mặt tăng dần, hãy kích hoạt lại Báo động đỏ hoặc gọi 115 ngay.</p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-3">
              <Link
                to={backPath}
                className="base-btn base-btn-primary px-6 py-2.5 text-xs font-bold justify-center"
              >
                <span>{backLabel}</span>
                <ArrowRight aria-hidden="true" size={18} />
              </Link>

              <button
                type="button"
                onClick={handleReset}
                className="base-btn base-btn-secondary px-5 py-2.5 text-xs cursor-pointer"
              >
                Khảo sát lại
              </button>
            </div>
          </div>
        ) : (
          /* Initial 4-Question Triage Form (< 30s) */
          <div className="ds-card p-6 sm:p-8 space-y-6">
            <div className="border-b border-[var(--base-border-opaque)] pb-4">
              <h1 tabIndex={-1} ref={heading} className="text-xl font-extrabold text-gray-900 mt-2">
                Sàng lọc dấu hiệu phản vệ
              </h1>
              <p className="text-xs text-gray-600 mt-1">
                Chọn Có hoặc Không cho từng câu hỏi về triệu chứng của bạn.
              </p>
            </div>

            <div className="space-y-4">
              {QUESTIONS.map((q) => {
                const answer = answers[q.id];
                return (
                  <div
                    key={q.id} role="group" aria-labelledby={q.id + "-title"} aria-describedby={q.id + "-question"}
                    className={`p-4 border transition-colors rounded-lg ${
                      answer === true
                        ? "border-rose-500 bg-rose-50/50"
                        : answer === false
                        ? "border-emerald-500 bg-emerald-50/30"
                        : "border-[var(--base-border-opaque)] bg-white hover:bg-gray-50/70"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="h-8 w-8 bg-gray-100 text-[var(--dm-accent)] flex items-center justify-center shrink-0 mt-0.5 rounded-full">
                          <q.icon size={20} aria-hidden="true" />
                        </div>
                        <div>
                          <div id={q.id + "-title"} className="text-base font-bold text-gray-900">{q.title}</div>
                          <p id={q.id + "-question"} className="text-sm text-gray-600 mt-0.5 leading-relaxed">{q.desc}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-auto">
                        <button
                          type="button"
                          aria-pressed={answer === true} onClick={() => handleSelect(q.id, true)}
                          className={`min-h-[48px] min-w-[84px] px-5 py-2.5 text-sm font-bold border transition-colors cursor-pointer rounded-lg ${
                            answer === true
                              ? "bg-[#DC2626] text-white border-[#DC2626]"
                              : "bg-white text-[#B91C1C] border-rose-300 hover:bg-rose-50"
                          }`}
                        >
                          Có
                        </button>
                        <button
                          type="button"
                          aria-pressed={answer === false} onClick={() => handleSelect(q.id, false)}
                          className={`min-h-[48px] min-w-[96px] px-5 py-2.5 text-sm font-bold border transition-colors cursor-pointer rounded-lg ${
                            answer === false
                              ? "bg-[#15803D] text-white border-[#15803D]"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-100"
                          }`}
                        >
                          {answer === false && <span aria-hidden="true">✓ </span>}Không
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 text-center text-xs text-slate-600">
              Đã trả lời {Object.values(answers).filter(value => value !== null).length}/4 câu
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="py-4 border-t border-[var(--base-border-opaque)] bg-white text-center text-xs text-slate-600">
        Bệnh viện Da liễu Trung ương © 2026 • Hệ thống Chăm sóc &amp; Theo dõi Mày đay DrMayDay
      </footer>
    </div>
  );
}
