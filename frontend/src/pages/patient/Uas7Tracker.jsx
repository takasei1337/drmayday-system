import { useState, useEffect, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowLeft, CheckCircle2, Info } from "lucide-react";
import { useList } from "../../hooks/useList";
import { patientWeek } from "./patientWeek";
import LoadState from "../../components/common/LoadState";
import LesionTracker from "./LesionTracker";
import {
  authService,
  getStoredUser,
  medicalRecordService,
  patientTrackingService,
} from "../../services";
import { getDailyUasBand, getUas7Band } from "../../utils/uas7";
import { Alert, Button, CardSkeleton, DatePicker, Pagination, TabBar } from "../../ds2/index";
import "../../ds2/ClinicalDiary.css";

function getLocalTodayIso() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toIsoDate(raw) {
  const str = String(raw || "").trim();
  if (!str) return "";
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = str.match(/^(\d{2})[/-](\d{2})[/-](\d{4})/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  return str.slice(0, 10);
}

function formatDisplayDate(raw) {
  const iso = toIsoDate(raw);
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return String(raw || "—");
}

const HSS_OPTIONS = [
  { val: 0, title: "0 - Không có", desc: "Không xuất hiện nốt sẩn" },
  { val: 1, title: "1 - Nhẹ", desc: "Dưới 20 nốt / 24 giờ" },
  { val: 2, title: "2 - Vừa", desc: "20–50 nốt / 24 giờ" },
  { val: 3, title: "3 - Nặng", desc: "Trên 50 nốt hoặc mảng lớn" },
];

const ISS_OPTIONS = [
  { val: 0, title: "0 - Không ngứa", desc: "Không có cảm giác ngứa" },
  { val: 1, title: "1 - Nhẹ", desc: "Ngứa nhẹ, không ảnh hưởng" },
  { val: 2, title: "2 - Vừa", desc: "Ngứa gây khó chịu" },
  { val: 3, title: "3 - Nặng", desc: "Ngứa dữ dội, cản trở sinh hoạt" },
];

const AAS_QUESTIONS = [
  "1. Mức độ khó chịu vật lý do sưng phù",
  "2. Hạn chế hoạt động sinh hoạt hàng ngày",
  "3. Ảnh hưởng thẩm mỹ / ngoại hình giao tiếp",
  "4. Đánh giá độ nặng tổng thể của đợt phù",
];

const AAS_SCALE = [
  { v: 0, t: "0 - Không" },
  { v: 1, t: "1 - Nhẹ" },
  { v: 2, t: "2 - Vừa" },
  { v: 3, t: "3 - Nặng" },
];

function severityText(band) {
  return ({ severe: "#991b1b", moderate: "#92400e", well_controlled: "#166534" })[band.key] || band.fg;
}

export default function Uas7Tracker({
  embedded = false,
  recordId: recordIdProp = null,
  recordStatus = null,
  clinicalType = null,
}) {
  const { page, limit, setPage, setLimit } = useList(5);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = !embedded && searchParams.get("tab") === "lesions" ? "lesions" : "scoring";

  const [error, setError] = useState(null);
  const [embeddedScoreTab, setEmbeddedScoreTab] = useState("uas7");
  const activeScoreTab = embedded
    ? embeddedScoreTab
    : searchParams.get("score") === "aas7"
    ? "aas7"
    : "uas7";
  const setActiveScoreTab = score => {
    if (embedded) setEmbeddedScoreTab(score);
    else setSearchParams({ score });
  };

  const todayIso = getLocalTodayIso();
  const [eligible, setEligible] = useState(false);
  const [ineligibleReason, setIneligibleReason] = useState("none");
  const [eligibleRecordId, setEligibleRecordId] = useState(null);
  const [scores, setScores] = useState([]);
  const [aasScores, setAasScores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingUas, setSavingUas] = useState(false);
  const [savingAas, setSavingAas] = useState(false);

  // UAS7 state
  const [hss, setHss] = useState(null);
  const [iss, setIss] = useState(null);
  const [scoreDate, setScoreDate] = useState(todayIso);

  // AAS7 state
  const [aasDate, setAasDate] = useState(todayIso);
  const [hasAngioedema, setHasAngioedema] = useState(null);
  const [aasDiscomfort, setAasDiscomfort] = useState(null);
  const [aasActivity, setAasActivity] = useState(null);
  const [aasAppearance, setAasAppearance] = useState(null);
  const [aasOverall, setAasOverall] = useState(null);

  const dailyScore = hss == null || iss == null ? null : hss + iss;
  const aasComplete =
    hasAngioedema === false ||
    (hasAngioedema === true && [aasDiscomfort, aasActivity, aasAppearance, aasOverall].every(Number.isFinite));
  const dailyAasScore = hasAngioedema
    ? aasDiscomfort + aasActivity + aasAppearance + aasOverall
    : 0;

  const loadAllScores = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const storedUid = getStoredUser()?.user_id || null;
      const profRes = await authService.getProfile({ silent: true }).catch(() => ({ data: {} }));
      const uid = profRes.data?.user_id || storedUid;

      const scoreCfg = {
        silent: true,
        ...(recordIdProp ? { params: { medical_record_id: recordIdProp } } : {}),
      };
      const [eligData, rawUas, rawAas] = await Promise.all([
        patientTrackingService.getUas7Eligibility({ silent: true }),
        uid ? patientTrackingService.getUas7PatientScores(uid, scoreCfg) : [],
        uid ? patientTrackingService.getAasPatientScores(uid, scoreCfg) : [],
      ]);

      const scopedEligible = recordIdProp
        ? recordStatus === "in_progress" && clinicalType !== "acute"
        : String(eligData?.eligible) === "true" && Boolean(eligData.medical_record_id);

      setEligible(scopedEligible);
      setEligibleRecordId(scopedEligible ? String(recordIdProp || eligData.medical_record_id) : null);

      if (!scopedEligible) {
        if (recordIdProp) {
          if (clinicalType === "acute") setIneligibleReason("acute_only");
          else if (["pending", "draft"].includes(String(recordStatus || "").toLowerCase())) {
            setIneligibleReason("pending_chronic");
          } else setIneligibleReason("closed");
        } else {
          const recRes = await medicalRecordService.listRecords({}, { silent: true });
          const records = recRes.items || [];
          const isChronicRec = r => {
            const tpl = String(r?.template_id || "").toUpperCase();
            const typ = String(r?.loai_benh_an || r?.clinical_type || "").toUpperCase();
            if (typ) return typ === "MAN" || typ === "CHRONIC" || typ === "MAN_TINH";
            return tpl.includes("CHRONIC");
          };
          const hasPendingChronic = records.some(
            r => isChronicRec(r) && ["pending", "draft"].includes(String(r?.status || "").toLowerCase())
          );
          const hasAnyChronic = records.some(isChronicRec);

          if (records.length === 0) setIneligibleReason("none");
          else if (hasPendingChronic) setIneligibleReason("pending_chronic");
          else if (!hasAnyChronic) setIneligibleReason("acute_only");
          else setIneligibleReason("closed");
        }
      }

      const normUas = (Array.isArray(rawUas) ? rawUas : [])
        .filter(s => !recordIdProp || Number(s.medical_record_id) === Number(recordIdProp))
        .filter(s => /^[0-6]$/.test(String(s.daily_score ?? "").trim()))
        .map(s => ({
          medical_record_id: s.medical_record_id,
          score_date: toIsoDate(s.score_date),
          daily_score: Number(s.daily_score || 0),
          hss7: Number(s.hss7 || 0),
          iss7: Number(s.iss7 || 0),
        }))
        .sort((a, b) => b.score_date.localeCompare(a.score_date));
      setScores(normUas);

      const normAas = (Array.isArray(rawAas) ? rawAas : [])
        .filter(a => !recordIdProp || Number(a.ma_ho_so_man ?? a.medical_record_id) === Number(recordIdProp))
        .map(a => ({
          recordId: a.ma_ho_so_man ?? a.medical_record_id,
          date: toIsoDate(a.ngay_theo_doi || a.score_date),
          has_swelling: Boolean(a.co_dot_sung_phu),
          daily_score: Number(a.diem_aas_ngay || 0),
          discomfort: a.muc_kho_chiu,
          activity: a.han_che_hoat_dong,
          appearance: a.anh_huong_ngoai_hinh,
          overall: a.do_nang_tong_the,
        }))
        .sort((a, b) => b.date.localeCompare(a.date));
      setAasScores(normAas);
    } catch (err) {
      setError(err);
      setEligible(false);
    } finally {
      setLoading(false);
    }
  }, [recordIdProp, recordStatus, clinicalType]);

  useEffect(() => {
    if (activeSection === "scoring") loadAllScores();
  }, [loadAllScores, activeSection]);

  const savedUas = scores.find(s => s.score_date === scoreDate);
  useEffect(() => {
    if (savedUas) {
      setHss(savedUas.hss7);
      setIss(savedUas.iss7);
    } else {
      setIss(null);
      setHss(null);
    }
  }, [savedUas, scoreDate]);

  const savedAas = aasScores.find(a => a.date === aasDate);
  useEffect(() => {
    const value = score => (score == null ? null : Number(score));
    setHasAngioedema(savedAas?.has_swelling ?? null);
    setAasDiscomfort(value(savedAas?.discomfort));
    setAasActivity(value(savedAas?.activity));
    setAasAppearance(value(savedAas?.appearance));
    setAasOverall(value(savedAas?.overall));
  }, [savedAas, aasDate]);

  const handleSubmit = async e => {
    e.preventDefault();
    if (!eligible || !eligibleRecordId || savingUas || dailyScore == null || !scoreDate) return;
    if (scores.some(s => s.score_date === scoreDate)) return toast.error("Ngày này đã có nhật ký UAS.");
    setSavingUas(true);
    try {
      const payload = {
        score_date: scoreDate,
        hss7: String(hss),
        iss7: String(iss),
      };
      if (eligibleRecordId) payload.medical_record_id = eligibleRecordId;
      await patientTrackingService.submitUas7Score(payload);
      toast.success("Đã lưu nhật ký UAS.");
      await loadAllScores();
    } catch (err) {
      toast.error(err.message || "Không thể ghi nhận điểm UAS7");
    } finally {
      setSavingUas(false);
    }
  };

  const handleSubmitAas = async e => {
    e.preventDefault();
    if (!eligible || !eligibleRecordId || savingAas || !aasComplete || !aasDate) return;
    setSavingAas(true);
    try {
      const payload = {
        medical_record_id: eligibleRecordId,
        ngay_theo_doi: aasDate,
        co_dot_sung_phu: hasAngioedema,
      };
      if (hasAngioedema) {
        payload.muc_kho_chiu = aasDiscomfort;
        payload.han_che_hoat_dong = aasActivity;
        payload.anh_huong_ngoai_hinh = aasAppearance;
        payload.do_nang_tong_the = aasOverall;
      }
      await patientTrackingService.submitAasScore(payload);
      toast.success("Đã lưu nhật ký AAS.");
      await loadAllScores();
    } catch (err) {
      toast.error(err.message || "Không thể lưu điểm AAS7");
    } finally {
      setSavingAas(false);
    }
  };

  const getSeverity = daily => {
    const band = getDailyUasBand(daily);
    return { label: band.label, fg: severityText(band), bg: band.bg, border: band.border };
  };

  const savedToday = scores.some(s => s.score_date === scoreDate);
  const week = patientWeek(scores, recordIdProp || eligibleRecordId);
  const weeklyBand = getUas7Band(week.total);
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const entry = scores.find(s => s.score_date === iso);
    return { iso, label: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`, entry };
  });

  const ineligibleMessage =
    ineligibleReason === "pending_chronic"
      ? "Bạn có thể ghi nhật ký sau khi bác sĩ tiếp nhận hồ sơ."
      : ineligibleReason === "acute_only"
      ? "Nhật ký chỉ dành cho hồ sơ mày đay mạn tính đang điều trị."
      : ineligibleReason === "closed"
      ? "Đợt điều trị đã kết thúc. Bạn vẫn có thể xem nhật ký."
      : "Bạn chưa có hồ sơ bệnh án. Hãy sàng lọc ban đầu để kích hoạt nhật ký theo dõi.";

  return (
    <div className="v2-diary">
      {!embedded && (
        <header className="v2-diary-head">
          <h1>Nhật ký theo dõi lâm sàng</h1>
          <Link to="/patient" style={{ textDecoration: "none" }}>
            <Button variant="secondary" size="sm" leadingIcon={<ArrowLeft size={16} />}>
              Trang chủ
            </Button>
          </Link>
        </header>
      )}

      {activeSection === "lesions" && <LesionTracker embedded />}

      {activeSection === "scoring" && (
        error ? (
          <LoadState error={error} retry={loadAllScores} />
        ) : loading ? (
          <div className="v2-diary-skeleton">
            <CardSkeleton count={1} />
            <CardSkeleton count={1} />
          </div>
        ) : (
          <>
            {!eligible && (
              <Alert variant="warning" message={ineligibleMessage}>
                {(ineligibleReason === "none" || ineligibleReason === "closed") && (
                  <div style={{ marginTop: 10 }}>
                    <Link to="/patient/screening?mode=new" style={{ textDecoration: "none" }}>
                      <Button variant="primary" size="sm">Tạo hồ sơ ngay</Button>
                    </Link>
                  </div>
                )}
              </Alert>
            )}

            <div className="v2-diary-toolbar">
              <TabBar
                ariaLabel="Chọn thang điểm theo dõi"
                tabs={[
                  { id: "uas7", label: "Mày đay (UAS7)", icon: "chart" },
                  { id: "aas7", label: "Phù mạch (AAS7)", icon: "activity" },
                ]}
                activeTab={activeScoreTab}
                onChange={setActiveScoreTab}
                variant="pills"
                size="sm"
              />
            </div>

            {activeScoreTab === "uas7" ? (
              <div className="v2-diary-grid">
                <section className="v2-diary-card">
                  <div className="v2-diary-card-head">
                    <h2>Ghi triệu chứng mày đay</h2>
                    <div className="v2-diary-date-wrap">
                      <DatePicker
                        id="uas-score-date"
                        form="uas-entry"
                        disabled={savingUas}
                        aria-label="Ngày ghi nhận UAS"
                        required
                        max={todayIso}
                        value={scoreDate}
                        onChange={e => setScoreDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <form id="uas-entry" onSubmit={handleSubmit} style={{ display: "grid", gap: 18 }}>
                    <div className="v2-diary-group">
                      <div className="v2-diary-group-head">
                        <strong>1. Số lượng nốt sẩn (HSS)</strong>
                        <span className="v2-diary-score-chip">
                          <b>{hss ?? "—"}</b> / 3 điểm
                        </span>
                      </div>
                      <div className="v2-diary-options">
                        {HSS_OPTIONS.map(opt => {
                          const selected = hss === opt.val;
                          const disabled = savedToday || savingUas || !eligible;
                          return (
                            <label
                              key={opt.val}
                              className="v2-diary-option"
                              data-selected={selected}
                              data-disabled={disabled}
                            >
                              <input
                                type="radio"
                                name="hss"
                                disabled={disabled}
                                checked={selected}
                                onChange={() => setHss(opt.val)}
                              />
                              <div>
                                <strong>{opt.title}</strong>
                                <span>{opt.desc}</span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="v2-diary-group">
                      <div className="v2-diary-group-head">
                        <strong>2. Mức độ ngứa (ISS)</strong>
                        <span className="v2-diary-score-chip">
                          <b>{iss ?? "—"}</b> / 3 điểm
                        </span>
                      </div>
                      <div className="v2-diary-options">
                        {ISS_OPTIONS.map(opt => {
                          const selected = iss === opt.val;
                          const disabled = savedToday || savingUas || !eligible;
                          return (
                            <label
                              key={opt.val}
                              className="v2-diary-option"
                              data-selected={selected}
                              data-disabled={disabled}
                            >
                              <input
                                type="radio"
                                name="iss"
                                disabled={disabled}
                                checked={selected}
                                onChange={() => setIss(opt.val)}
                              />
                              <div>
                                <strong>{opt.title}</strong>
                                <span>{opt.desc}</span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {eligible && dailyScore == null && (
                      <p role="status" className="v2-diary-hint">
                        Chọn mức độ cho cả hai câu để lưu nhật ký.
                      </p>
                    )}

                    <div className="v2-diary-footer">
                      <div>
                        <span className="v2-diary-total-label">Tổng điểm ngày (HSS + ISS)</span>
                        <div className="v2-diary-total-val">
                          <strong>{dailyScore ?? "—"}</strong>
                          <span>/ 6 điểm</span>
                        </div>
                      </div>
                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        loading={savingUas}
                        disabled={savingUas || !eligible || savedToday || dailyScore == null}
                        leadingIcon={<CheckCircle2 size={18} />}
                      >
                        {savedToday ? "Đã ghi ngày này" : savingUas ? "Đang lưu..." : "Lưu kết quả"}
                      </Button>
                    </div>
                  </form>
                </section>

                <aside className="v2-diary-side">
                  <section className="v2-diary-card">
                    <div className="v2-diary-card-head">
                      <h3>Nhật ký UAS 7 ngày</h3>
                      <span
                        className="v2-diary-pill"
                        style={{
                          backgroundColor: weeklyBand.bg,
                          color: severityText(weeklyBand),
                          borderColor: weeklyBand.border,
                        }}
                      >
                        {week.total == null
                          ? `Đã ghi ${week.count}/7 ngày`
                          : (
                            <>
                              <strong>{week.total}/42</strong>
                              <span className="ml-1.5">{weeklyBand.label}</span>
                            </>
                          )}
                      </span>
                    </div>

                    <div className="v2-diary-week">
                      {last7Days.map(day => {
                        const hasData = Boolean(day.entry);
                        const band = hasData ? getDailyUasBand(day.entry.daily_score) : getUas7Band(null);
                        return (
                          <button
                            key={day.iso}
                            type="button"
                            disabled={savingUas}
                            onClick={() => setScoreDate(day.iso)}
                            className="v2-diary-day"
                            data-recorded={hasData}
                            data-active={scoreDate === day.iso}
                            style={
                              hasData
                                ? {
                                    backgroundColor: band.bg,
                                    color: severityText(band),
                                    borderColor: band.border,
                                  }
                                : undefined
                            }
                            title={
                              hasData
                                ? `${day.iso}: ${day.entry.daily_score}/6 (${band.label})`
                                : `${day.iso}: Chưa ghi`
                            }
                          >
                            <small>{day.label}</small>
                            <strong>{hasData ? day.entry.daily_score : "—"}</strong>
                          </button>
                        );
                      })}
                    </div>

                    {scores.length === 0 ? (
                      <p className="v2-diary-empty">Chưa có bản ghi điểm UAS7 nào.</p>
                    ) : (
                      <div>
                        <div className="v2-diary-history">
                          {scores.slice((page - 1) * limit, page * limit).map(s => {
                            const sev = getSeverity(s.daily_score);
                            const isToday = s.score_date === todayIso;
                            return (
                              <div key={s.score_date} className="v2-diary-history-row">
                                <div>
                                  <div className="v2-diary-history-date">
                                    <span>{formatDisplayDate(s.score_date)}</span>
                                    {isToday && <span className="v2-diary-today">Hôm nay</span>}
                                  </div>
                                  <div className="v2-diary-history-meta">
                                    {!embedded && s.medical_record_id && (
                                      <span className="v2-diary-meta-chip">HS-{s.medical_record_id}</span>
                                    )}
                                    <span className="v2-diary-meta-chip">Sẩn (HSS): <strong>{s.hss7}/3</strong></span>
                                    <span className="v2-diary-meta-chip">Ngứa (ISS): <strong>{s.iss7}/3</strong></span>
                                  </div>
                                </div>
                                <div className="v2-diary-history-score">
                                  <strong>
                                    {s.daily_score} <span>/ 6</span>
                                  </strong>
                                  <span
                                    className="v2-diary-pill"
                                    style={{
                                      backgroundColor: sev.bg,
                                      color: sev.fg,
                                      borderColor: sev.border,
                                    }}
                                  >
                                    {sev.label}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        <Pagination
                          currentPage={page}
                          pageSize={limit}
                          totalItems={scores.length}
                          onPageChange={setPage}
                          onPageSizeChange={setLimit}
                        />
                      </div>
                    )}
                  </section>

                  <div className="v2-diary-guide">
                    <div className="v2-diary-guide-head">
                      <Info size={16} aria-hidden="true" />
                      <span>Ý nghĩa lâm sàng thang điểm UAS7 (5 mức thống nhất)</span>
                    </div>
                    <p>
                      0: Sạch bệnh · 1–6: Kiểm soát tốt · 7–15: Nhẹ · 16–27: Trung bình · 28–42: Nặng (cần bác sĩ điều chỉnh phác đồ).
                    </p>
                  </div>
                </aside>
              </div>
            ) : (
              <div className="v2-diary-grid">
                <form onSubmit={handleSubmitAas} className="v2-diary-card">
                  <div className="v2-diary-card-head">
                    <h2>Thang điểm phù mạch (AAS7)</h2>
                    <div className="v2-diary-date-wrap">
                      <DatePicker
                        id="aas-score-date"
                        disabled={savingAas}
                        aria-label="Ngày ghi nhận phù mạch"
                        required
                        max={todayIso}
                        value={aasDate}
                        onChange={e => setAasDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="v2-diary-group">
                    <div className="v2-diary-group-head">
                      <strong>Trong 24 giờ qua, bạn có xuất hiện đợt sưng phù mạch nào không? *</strong>
                    </div>
                    <div className="v2-diary-options">
                      <label
                        className="v2-diary-option"
                        data-selected={hasAngioedema === false}
                        data-disabled={savingAas || !eligible}
                      >
                        <input
                          type="radio"
                          name="angioedema"
                          disabled={savingAas || !eligible}
                          checked={hasAngioedema === false}
                          onChange={() => setHasAngioedema(false)}
                        />
                        <div>
                          <strong>Không có đợt phù mạch</strong>
                          <span>0 điểm</span>
                        </div>
                      </label>
                      <label
                        className="v2-diary-option"
                        data-selected={hasAngioedema === true}
                        data-disabled={savingAas || !eligible}
                      >
                        <input
                          type="radio"
                          name="angioedema"
                          disabled={savingAas || !eligible}
                          checked={hasAngioedema === true}
                          onChange={() => setHasAngioedema(true)}
                        />
                        <div>
                          <strong>Có sưng phù mô sâu</strong>
                          <span>Môi, mí mắt, tay chân</span>
                        </div>
                      </label>
                    </div>
                  </div>

                  {hasAngioedema && (
                    <div className="v2-diary-group" style={{ gap: 16 }}>
                      {[
                        { label: AAS_QUESTIONS[0], val: aasDiscomfort, setter: setAasDiscomfort },
                        { label: AAS_QUESTIONS[1], val: aasActivity, setter: setAasActivity },
                        { label: AAS_QUESTIONS[2], val: aasAppearance, setter: setAasAppearance },
                        { label: AAS_QUESTIONS[3], val: aasOverall, setter: setAasOverall },
                      ].map((q, idx) => (
                        <div key={idx} style={{ display: "grid", gap: 8 }}>
                          <div className="v2-diary-group-head">
                            <strong>{q.label}</strong>
                            <span className="v2-diary-score-chip">
                              <b>{q.val ?? "—"}</b> / 3 điểm
                            </span>
                          </div>
                          <div className="v2-diary-scale-4">
                            {AAS_SCALE.map(opt => (
                              <button
                                key={opt.v}
                                type="button"
                                aria-pressed={q.val === opt.v}
                                disabled={savingAas || !eligible}
                                onClick={() => q.setter(opt.v)}
                                className="v2-diary-scale-btn"
                              >
                                {opt.t}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {eligible && !aasComplete && (
                    <p role="status" className="v2-diary-hint">
                      {hasAngioedema ? "Chọn mức độ cho cả bốn câu để lưu." : "Chọn tình trạng phù mạch để lưu."}
                    </p>
                  )}

                  <div className="v2-diary-footer">
                    <div>
                      <span className="v2-diary-total-label">Tổng điểm AAS ngày</span>
                      <div className="v2-diary-total-val">
                        <strong>{aasComplete ? dailyAasScore : "—"}</strong>
                        <span>/ 12 điểm</span>
                      </div>
                    </div>
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      loading={savingAas}
                      disabled={savingAas || !eligible || !aasComplete}
                      leadingIcon={<CheckCircle2 size={18} />}
                    >
                      {savingAas ? "Đang lưu..." : "Lưu kết quả"}
                    </Button>
                  </div>
                </form>

                <aside className="v2-diary-side">
                  <section className="v2-diary-card">
                    <div className="v2-diary-card-head">
                      <h3>Lịch sử phù mạch ({aasScores.length})</h3>
                    </div>
                    {aasScores.length === 0 ? (
                      <p className="v2-diary-empty">Chưa có bản ghi AAS nào.</p>
                    ) : (
                      <div>
                        <div className="v2-diary-history">
                          {aasScores.slice((page - 1) * limit, page * limit).map(item => (
                            <div key={item.date} className="v2-diary-history-row">
                              <div>
                                <div className="v2-diary-history-date">{formatDisplayDate(item.date)}</div>
                                <div className="v2-diary-history-meta">
                                  {!embedded && item.recordId && (
                                    <span className="v2-diary-meta-chip">HS-{item.recordId}</span>
                                  )}
                                  <span>{item.has_swelling ? "Có đợt sưng phù mạch" : "Không có phù mạch"}</span>
                                </div>
                              </div>
                              <span
                                className="v2-diary-pill"
                                style={
                                  item.has_swelling
                                    ? { backgroundColor: "#fef3c7", color: "#92400e", borderColor: "#fde68a" }
                                    : { backgroundColor: "#e4f7f2", color: "#00565a", borderColor: "#c8eee5" }
                                }
                              >
                                {item.daily_score} / 12 điểm
                              </span>
                            </div>
                          ))}
                        </div>
                        <Pagination
                          currentPage={page}
                          pageSize={limit}
                          totalItems={aasScores.length}
                          onPageChange={setPage}
                          onPageSizeChange={setLimit}
                        />
                      </div>
                    )}
                  </section>
                </aside>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
