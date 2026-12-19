import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronRight, ClipboardList, FolderHeart, Hospital, UsersRound } from "lucide-react";
import { Cell, Pie, PieChart } from "recharts";
import { adminService, medicalRecordService } from "../../services";
import { useResource } from "../../hooks/useList";
import { Alert, StatSkeleton, CardSkeleton } from "../../ds2/feedback";
import "../../ds2/Overview.css";

const number = new Intl.NumberFormat("vi-VN");
const percent = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });

async function fetchOverview(signal) {
  const config = { signal, silent: true };
  const records = async status => (await medicalRecordService.listRecords({ page: 1, limit: 1, status }, config)).total;
  const users = async role_id => (await adminService.listUsers({ page: 1, limit: 1, role_id }, config)).total;
  const [cases, waiting, treating, finished, accounts, patients, doctors, admins, branches, departments, rooms, forms] =
    await Promise.all([
      records(), records("pending"), records("in_progress"), records("completed"),
      users(), users(4), users(2), users(1),
      adminService.listBranches(config), adminService.listDepartments({}, config),
      adminService.listRooms({}, config), adminService.listTemplates({ ...config, limit: 1 }),
    ]);
  return {
    totals: [
      { path: "records", label: "Bệnh án", value: cases, icon: FolderHeart },
      { path: "users", label: "Tài khoản", value: accounts, icon: UsersRound },
      { path: "topology", label: "Đơn vị y tế", value: branches.length + departments.length + rooms.length, icon: Hospital },
      { path: "form-builder", label: "Biểu mẫu câu hỏi", value: forms.total, icon: ClipboardList },
    ],
    cases,
    accounts,
    states: [
      { name: "Chờ tiếp nhận", count: waiting, status: "pending", tint: "#d48a31" },
      { name: "Đang điều trị", count: treating, status: "in_progress", tint: "#5287c0" },
      { name: "Hoàn thành", count: finished, status: "completed", tint: "var(--v2-accent)" },
    ],
    roles: [
      { name: "Bệnh nhân", count: patients, role: "patient", tint: "var(--v2-accent)" },
      { name: "Bác sĩ", count: doctors, role: "doctor", tint: "#42baa4" },
      { name: "Quản trị", count: admins, role: "admin", tint: "#90afe0" },
    ],
  };
}

function CaseBreakdown({ cases, states }) {
  return <section className="v2-report v2-status-report">
    <h2>Bệnh án theo trạng thái</h2>
    <div className="v2-status-rows">
      {states.map(({ name, status, count, tint }) => {
        const fraction = cases ? count / cases : 0;
        return <Link key={status} to={`/admin/records?status=${status}`}>
          <span>{name}</span>
          <strong>{number.format(count)}</strong>
          <small>{cases ? percent.format(fraction) : "—"}</small>
          <div aria-hidden><div style={{ width: Math.min(fraction * 100, 100) + "%", background: tint }} /></div>
        </Link>;
      })}
    </div>
  </section>;
}

function AccountBreakdown({ roles, accounts }) {
  const [selected, select] = useState(null);
  return <section className="v2-report">
    <h2>Tài khoản theo vai trò</h2>
    <div className="v2-role-report">
      <div aria-hidden className="v2-role-ring">
        <PieChart width={204} height={204} accessibilityLayer={false}>
          <Pie rootTabIndex={-1} data={roles} dataKey="count" nameKey="name" startAngle={90} endAngle={-270}
            innerRadius={72} outerRadius={100} strokeWidth={4} stroke="white" cornerRadius={5}
            isAnimationActive={false}
            onMouseEnter={(_, index) => select(roles[index])} onMouseLeave={() => select(null)}>
            {roles.map(role => <Cell key={role.role} fill={role.tint} opacity={!selected || selected === role ? 1 : .4} />)}
          </Pie>
        </PieChart>
        <span><strong>{number.format(selected?.count ?? accounts)}</strong>{selected?.name ?? "Tài khoản"}</span>
      </div>
      <div className="v2-role-links">
        {roles.map(item => <Link key={item.role} to={`/admin/users?role=${item.role}`}
          onMouseEnter={() => select(item)} onFocus={() => select(item)}
          onMouseLeave={() => select(null)} onBlur={() => select(null)}>
          <i style={{ background: item.tint }} aria-hidden />
          {item.name}
          <strong>{number.format(item.count)}</strong>
          <ChevronRight size={16} aria-hidden />
        </Link>)}
      </div>
    </div>
  </section>;
}

export default function Overview() {
  const { data, loading, error, retry } = useResource(fetchOverview, []);
  return <div className="v2-overview">
    <h1>Tổng quan vận hành</h1>
    {loading && <><StatSkeleton /><CardSkeleton count={2} /></>}
    {error && <Alert variant="error" title="Chưa tải được số liệu" message="Kiểm tra kết nối rồi thử lại."
      actions={[{ label: "Thử lại", onClick: retry }]} />}
    {data && <>
      <section className="v2-totals" aria-label="Số liệu toàn hệ thống">
        {data.totals.map(({ path, label, value, icon: Icon }) => (
          <Link key={path} to={`/admin/${path}`} className="v2-report">
            <span><Icon size={21} strokeWidth={1.8} aria-hidden /></span>
            {label}
            <ArrowUpRight size={18} aria-hidden />
            <strong>{number.format(value)}</strong>
          </Link>
        ))}
      </section>
      <div className="v2-reports">
        <CaseBreakdown {...data} />
        <AccountBreakdown {...data} />
      </div>
    </>}
  </div>;
}
