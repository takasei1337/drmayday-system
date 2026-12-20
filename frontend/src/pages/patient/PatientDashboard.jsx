import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  Camera,
  ChevronRight,
  FolderHeart,
  NotebookPen,
  Plus,
  Stethoscope,
  Pill,
  FlaskConical,
  Activity,
  TriangleAlert,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { homeRecord, diaryAvailable } from "./patientNavigation";
import { patientWeek } from "./patientWeek";
import { useResource } from "../../hooks/useList";
import LoadState from "../../components/common/LoadState";
import { withSource } from "../../utils/navigation";
import {
  authService,
  getStoredUser,
  medicalRecordService,
  patientTrackingService,
} from "../../services";
import { getUas7Band, getDailyUasBand } from "../../utils/uas7";
import {
  StatusBadge,
  getLabStatusMeta,
  getClinicalTypeMeta,
  getMedicalRecordStatusMeta,
} from "../../ds2/index";
import "../../ds2/Home.css";

const shortDate = (date) => date.slice(8) + "/" + date.slice(5, 7);

function WeekChart({ week, code }) {
  const { days, count, total } = week;
  return (
    <section className="ph-panel ph-week">
      <div className="ph-row">
        <h2>
          <Activity size={20} />
          Nhật ký 7 ngày
        </h2>
        <span>
          {shortDate(days[0].date)} – {shortDate(days[6].date)}
        </span>
      </div>
      <p className="ph-week-meta">
        <span>Điểm UAS mỗi ngày (0–6)</span>
        {code && <span className="ph-week-code">{code}</span>}
      </p>
      <ol className="sr-only">
        {days.map(({ date, score }) => (
          <li key={date}>
            {shortDate(date)} ·{" "}
            {score === null
              ? "Chưa ghi"
              : score + " điểm, " + getDailyUasBand(score).label}
          </li>
        ))}
      </ol>
      <div className="ph-chart" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={days}
            margin={{ top: 15, left: 0, right: 25, bottom: 0 }}
          >
            <defs>
              <linearGradient id="ph-water" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#17c2aa" stopOpacity=".36" />
                <stop offset="1" stopColor="#17c2aa" stopOpacity=".02" />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="#dae7eb"
              strokeDasharray="4 4"
            />
            <XAxis
              dataKey="date"
              interval={0}
              tickFormatter={(v, i) => (i === 6 ? "Nay" : shortDate(v))}
              tickLine={false}
              axisLine={false}
              tickMargin={10}
            />
            <YAxis
              width={25}
              domain={[0, 6]}
              ticks={[0, 2, 4, 6]}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              labelFormatter={shortDate}
              filterNull={false}
              contentStyle={{
                borderRadius: 10,
                border: "none",
                boxShadow: "0 6px 24px #21445022",
              }}
              formatter={(v) => [
                v == null ? "Chưa ghi" : v + " · " + getDailyUasBand(v).label,
                "UAS",
              ]}
            />
            <Area
              dataKey="score"
              type="monotone"
              stroke="#05877f"
              strokeWidth={3}
              dot={(props) =>
                props.payload?.score == null ? (
                  <g key={props.index} />
                ) : (
                  <circle
                    key={props.index}
                    cx={props.cx}
                    cy={props.cy}
                    r={4.5}
                    fill="white"
                    stroke="#05877f"
                    strokeWidth={2.5}
                  />
                )
              }
              fill="url(#ph-water)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="ph-progress">
        <div className="ph-days" aria-hidden="true">
          {days.map((day) => (
            <i key={day.date} className={day.score !== null ? "done" : ""} />
          ))}
        </div>
        {total === null ? (
          <span>
            <strong>Đã ghi {count}/7 ngày.</strong> Đủ 7 ngày sẽ có điểm UAS7.
          </span>
        ) : (
          <>
            <span>
              <strong>UAS7: {total}/42 điểm</strong>
            </span>
            <span className="ph-uas-band">{getUas7Band(total).label}</span>
          </>
        )}
      </div>
    </section>
  );
}

function JournalArt() {
  return (
    <svg className="ph-art" viewBox="0 0 290 200" aria-hidden="true">
      <defs>
        <linearGradient id="ph-cover" x1="0" y1="0" x2=".7" y2="1">
          <stop stopColor="#44d8c4" />
          <stop offset="1" stopColor="#007c84" />
        </linearGradient>
        <linearGradient id="ph-pen">
          <stop stopColor="#009892" />
          <stop offset=".45" stopColor="#6cf1d7" />
          <stop offset="1" stopColor="#00918a" />
        </linearGradient>
      </defs>
      <circle cx="153" cy="110" r="97" fill="#fff" opacity=".42" />
      <circle
        cx="153"
        cy="110"
        r="113"
        stroke="white"
        fill="none"
        opacity=".7"
      />
      <path
        fill="#64c7bb"
        d="M106 182Q39 167 23 118Q76 114 106 182M85 155Q44 118 63 70Q96 94 85 155"
      />
      <g transform="rotate(-12 142 104)">
        <rect x="88" y="32" width="112" height="148" rx="13" fill="#006773" />
        <rect x="91" y="32" width="105" height="144" rx="10" fill="white" />
        <rect
          x="85"
          y="24"
          width="112"
          height="147"
          rx="11"
          fill="url(#ph-cover)"
        />
        <rect
          x="96"
          y="23"
          width="8"
          height="148"
          fill="#006375"
          opacity=".24"
        />
        <path
          d="M148 111Q103 78 128 65Q139 60 148 72Q159 60 169 65Q193 78 148 111"
          fill="white"
        />
        <path
          d="M121 88h16l6-10 8 19 6-9h15"
          fill="none"
          stroke="#008885"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        <path
          d="M124 130h47M132 141h31"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
          opacity=".8"
        />
      </g>
      <g transform="rotate(31 213 110)">
        <rect
          x="204"
          y="39"
          width="18"
          height="120"
          rx="6"
          fill="url(#ph-pen)"
        />
        <rect x="204" y="60" width="18" height="5" fill="white" />
        <path fill="#fff1d3" d="M204 157h18l-9 22Z" />
        <path fill="#005367" d="M210 172h6l-3 7Z" />
      </g>
      <path
        d="M51 28v20M41 38h20M253 132v14M246 139h14"
        stroke="white"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}
function NextAction({ record, code, todayScore, recordLink, choose }) {
  const diary = diaryAvailable(record);
  const [title, action] = choose
    ? ["Chọn hồ sơ để ghi nhật ký", "Chọn hồ sơ"]
    : !record
      ? ["Bạn chưa có hồ sơ khám", "Tạo hồ sơ mới"]
      : diary
        ? [
            todayScore === undefined
              ? "Nhật ký triệu chứng"
              : todayScore === null
                ? "Ghi triệu chứng"
                : "Đã ghi " + todayScore + "/6 điểm UAS",
            todayScore != null ? "Xem kết quả" : "Mở nhật ký",
          ]
        : {
            pending: ["Đang chờ bác sĩ tiếp nhận", "Xem hồ sơ"],
            draft: ["Hồ sơ chưa gửi", "Kiểm tra và gửi"],
            completed: ["Đợt điều trị đã kết thúc", "Xem lịch sử"],
            cancelled: ["Hồ sơ đã hủy", "Xem lịch sử"],
          }[record.status] || ["Hồ sơ khám của bạn", "Xem hồ sơ"];
  const Icon = diary ? NotebookPen : FolderHeart;
  return (
    <section className="ph-feature">
      <div>
        <span>
          {code && (
            <>
              {code} <b>/</b>{" "}
            </>
          )}
          Hôm nay
        </span>
        <h2>{title}</h2>
        <Link
          to={
            choose
              ? "/patient/records"
              : record
                ? recordLink(diary ? "uas7" : "")
                : "/patient/screening?mode=new"
          }
        >
          <Icon size={18} aria-hidden="true" />
          {action}
          <ArrowRight size={16} />
        </Link>
      </div>
      <JournalArt />
    </section>
  );
}

function RecordCard({ record, code, recordLink }) {
  const status = getMedicalRecordStatusMeta(record.status);
  const type = record.clinical_type || record.loai_benh_an;
  return (
    <section className="ph-panel ph-record">
      <div className="ph-row">
        <h2>Hồ sơ khám</h2>
        <StatusBadge variant={status.variant} label={status.label} dot />
      </div>
      <div className="ph-code">
        <FolderHeart size={22} aria-hidden="true" />
        {code}
        {type && <span>{getClinicalTypeMeta(type).shortLabel}</span>}
      </div>
      <p>{record.diagnosis || record.instructions}</p>
      {record.assigned_doctor_name && (
        <div className="ph-doctor">
          <Stethoscope size={17} aria-hidden="true" />
          {record.assigned_doctor_name}
        </div>
      )}
      {diaryAvailable(record) && (
        <Link to={recordLink()}>
          Xem hồ sơ <ArrowRight size={16} aria-hidden="true" />
        </Link>
      )}
    </section>
  );
}

function RecordUpdates({ id }) {
  const updates = useResource(
    async (signal) => {
      const config = { signal, silent: true };
      const [labs, prescriptions] = await Promise.all([
        medicalRecordService.getLabResultsByRecord(id, config),
        medicalRecordService.getPrescriptionsByRecord(id, config),
      ]);
      return [
        ...labs.map((lab) => ({
          section: "labs",
          icon: FlaskConical,
          title: "Xét nghiệm",
          detail: getLabStatusMeta(lab.trang_thai || lab.status).label,
          date: lab.thoi_diem_thuc_hien || lab.created_at,
        })),
        ...prescriptions.map((rx) => ({
          section: "prescriptions",
          icon: Pill,
          title: "Đơn thuốc",
          detail: rx.items?.length ? rx.items.length + " loại thuốc" : "",
          date: rx.created_at,
        })),
      ]
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
        .filter(
          (item, i, all) =>
            all.findIndex((row) => row.section === item.section) === i,
        );
    },
    [id],
  );
  if (!updates.loading && !updates.data?.length && !updates.error) return null;
  return (
    <LoadState {...updates}>
      <section className="ph-panel ph-update">
        <h2>Cập nhật gần đây</h2>
        {updates.data?.map(({ section, icon: Icon, title, detail, date }) => (
          <Link
            key={section}
            to={withSource("/patient/records/" + id + "?section=" + section)}
          >
            <Icon size={20} aria-hidden="true" />
            <span>
              <strong>{title}</strong>
              <span className="ph-update-meta">
                {detail && <span>{detail}</span>}
                {date && <time>{new Date(date).toLocaleDateString("vi-VN")}</time>}
              </span>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        ))}
      </section>
    </LoadState>
  );
}

function QuickActions({ id, record, recordLink }) {
  const actions = [
    {
      to: withSource("/patient/screening?mode=new", "/patient"),
      icon: Plus,
      tone: "is-primary",
      title: "Tạo hồ sơ khám",
      subtitle: "Khởi tạo đợt khám mới",
    },
    {
      to:
        id && diaryAvailable(record)
          ? recordLink("uas7")
          : id
            ? recordLink()
            : "/patient/records",
      icon: NotebookPen,
      tone: "is-teal",
      title: "Ghi triệu chứng",
      subtitle: "Nhật ký UAS hôm nay",
    },
    {
      to: id ? recordLink("lesions") : "/patient/records",
      icon: Camera,
      tone: "is-indigo",
      title: "Gửi ảnh tổn thương",
      subtitle: "Lưu hình ảnh vùng da",
    },
    {
      to: "/emergency-triage",
      icon: TriangleAlert,
      tone: "is-danger",
      title: "Sàng lọc phản vệ",
      subtitle: "Kiểm tra dấu hiệu cấp cứu",
    },
  ];
  return (
    <section className="ph-quick-bar" aria-label="Thao tác nhanh">
      <div className="ph-quick-list">
        {actions.map(({ to, icon: Icon, tone, title, subtitle }) => (
          <Link
            key={title}
            to={to}
            className={`ph-quick-item${tone === "is-danger" ? " is-danger" : ""}`}
          >
            <span className={`ph-quick-icon ${tone}`} aria-hidden="true">
              <Icon size={20} />
            </span>
            <span className="ph-quick-text">
              <strong>{title}</strong>
              <small>{subtitle}</small>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default function PatientDashboard() {
  const user = getStoredUser() || {};
  const profile = useResource(
    async (signal) => {
      const config = { silent: true, signal };
      const { data } = await authService.getProfile(config).catch(() => ({}));
      const uid = data?.user_id || user.user_id;
      const records = uid
        ? await medicalRecordService.getPatientHistory(uid, config)
        : [];
      return {
        uid,
        name: data?.full_name || user.full_name,
        ...homeRecord(records),
      };
    },
    [user.user_id],
  );
  const { uid, name, record, choose } = profile.data || {};
  const id = record?.medical_record_id;
  const code = id ? record.record_code || "HS-" + id : null;
  const recordLink = (tab) =>
    withSource("/patient/records/" + id + (tab ? "?tab=" + tab : ""));
  const scores = useResource(
    async (signal) => {
      if (!id || !diaryAvailable(record)) return null;
      const rows = await patientTrackingService.getUas7PatientScores(uid, {
        signal,
        silent: true,
        params: { medical_record_id: id },
      });
      return patientWeek(rows, id);
    },
    [uid, id, record?.status, record?.clinical_type],
  );
  const firstName = name?.trim().split(/\s+/).pop();
  const date = new Date().toLocaleDateString("vi-VN", { dateStyle: "full" });

  return (
    <div className="ph-home">
      <div className="ph-greeting">
        <h1>{firstName ? "Xin chào, " + firstName + "!" : "Xin chào!"}</h1>
        <span>
          <CalendarDays size={17} aria-hidden="true" />
          {date}
        </span>
      </div>
      <LoadState {...profile}>
        <QuickActions id={id} record={record} recordLink={recordLink} />
        <div className={id ? "ph-grid" : "ph-single"}>
          <div className="ph-primary">
            <NextAction
              choose={choose}
              record={record}
              code={code}
              recordLink={recordLink}
              todayScore={scores.data?.days[6].score}
            />
            {diaryAvailable(record) && (
              <LoadState {...scores}>
                {scores.data && <WeekChart week={scores.data} code={code} />}
              </LoadState>
            )}
          </div>
          {id && (
            <div className="ph-rail">
              <RecordCard record={record} code={code} recordLink={recordLink} />
              <RecordUpdates id={id} />
            </div>
          )}
        </div>
      </LoadState>
    </div>
  );
}
