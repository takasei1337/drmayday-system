import { Pencil, Building2 } from "lucide-react";
import "./AdminDirectory.css";
import RecordDetailAction from "../../components/common/RecordDetailAction";
import { relatedRows } from "./relatedRows";
import { useState, useEffect, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { adminService, medicalRecordService } from "../../services";
import { RecordStatus, UnitStatus } from "./AdminStatus";
import { withSource } from "../../utils/navigation";
import {
  Button,
  DetailSkeleton,
  EmptyState,
  Modal,
  Select,
  StatusBadge,
  Tooltip,
  TruncatedText,
  getClinicalTypeMeta,
} from "../../components/ui";
import LoadState from "../../components/common/LoadState";

const DEPT_TYPES = [
  "Lâm sàng",
  "Cận lâm sàng",
  "Tiếp đón & Hành chính",
  "Hồi sức - Cấp cứu",
];

export default function TopologyDetail() {
  const { unitType, unitId } = useParams();
  return <TopologyDetailPanel key={unitType + "/" + unitId} />;
}

function TopologyDetailPanel() {
  const { unitType, unitId } = useParams();

  const validTypes = ["branches", "departments", "rooms"];
  const isTypeValid = validTypes.includes(unitType);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [staffUsers, setUsers] = useState([]);
  const [roomRecords, setRecords] = useState([]);

  const [showEditModal, setShowEditModal] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    detail: "",
    phone: "",
    departmentType: "Lâm sàng",
    branchId: "",
    departmentId: "",
  });

  const loadData = useCallback(async () => {
    if (!isTypeValid || !unitId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const roomList = adminService.listRooms({}, { silent: true });
      const unitField = {branches:"branch_id", departments:"department_id", rooms:"room_id"}[unitType];
      const [brList, dpList, rmList, usrRes, recRes] = await Promise.all([
        adminService.listBranches({ silent: true }),
        adminService.listDepartments({}, { silent: true }),
        roomList,
        relatedRows(
          params => adminService.listUsers(params, { silent: true }),
          user => Number(user.role_id) !== 4 && Number(user[unitField]) === Number(unitId)
        ),
        unitType === "rooms" ? roomList.then(rooms => {
          const room = rooms.find(r => Number(r.id) === Number(unitId));
          if (!room) return [];
          const unique = rooms.filter(r => r.name === room.name).length === 1;
          return relatedRows(
            params => medicalRecordService.listRecords(params, { silent: true }),
            r => r.room_id != null ? Number(r.room_id) === Number(unitId) : unique && r.room_name === room.name
          );
        }) : [],
      ]);
      setBranches(brList || []);
      setDepartments(dpList || []);
      setRooms(rmList || []);
      setUsers(usrRes);
      setRecords(recRes);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [isTypeValid, unitType, unitId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return <DetailSkeleton />;
  }

  const idNum = Number(unitId);
  const unit =
    unitType === "branches"
      ? branches.find((b) => Number(b.id) === idNum)
      : unitType === "departments"
      ? departments.find((d) => Number(d.id) === idNum)
      : unitType === "rooms"
      ? rooms.find((r) => Number(r.id) === idNum)
      : null;

  if (!isTypeValid || error || !unit) {
    return (
      <div className="space-y-5">
        <div className="ds-card p-6">
          {error ? (
            <LoadState error={error} retry={loadData} />
          ) : (
            <EmptyState
              icon="buildings"
              title="Không tìm thấy đơn vị hạ tầng y tế"
              description="Cơ sở, khoa hoặc phòng khám không tồn tại hoặc đã bị xóa."
            />
          )}
        </div>
      </div>
    );
  }

  const unitMeta =
    unitType === "branches"
      ? { label: "Cơ sở bệnh viện", code: `CS-${String(unit.id).padStart(3, "0")}`, icon: "buildings" }
      : unitType === "departments"
      ? { label: "Khoa chuyên môn", code: `KH-${String(unit.id).padStart(3, "0")}`, icon: "health" }
      : { label: "Phòng khám / Chức năng", code: `PK-${String(unit.id).padStart(3, "0")}`, icon: "element-plus" };

  const parentBranch =
    unitType === "departments" || unitType === "rooms"
      ? branches.find((b) => Number(b.id) === Number(unit.branch_id)) || null
      : null;
  const parentDept =
    unitType === "rooms"
      ? departments.find((d) => Number(d.id) === Number(unit.department_id)) || null
      : null;

  const childDepts =
    unitType === "branches" ? departments.filter((d) => Number(d.branch_id) === idNum) : [];
  const childRooms =
    unitType === "branches"
      ? rooms.filter((r) => Number(r.branch_id) === idNum)
      : unitType === "departments"
      ? rooms.filter((r) => Number(r.department_id) === idNum)
      : [];

  const getBranchName = (bId) =>
    branches.find((b) => Number(b.id) === Number(bId))?.name || `Cơ sở #${bId}`;
  const getDeptName = (dId) =>
    departments.find((d) => Number(d.id) === Number(dId))?.name || "Chưa phân khoa";

  const openEdit = () => {
    setEditForm({
      name: unit.name || "",
      detail: unitType === "branches" ? unit.address || "" : unit.description || "",
      phone: unit.phone || "",
      departmentType: unit.type || "Lâm sàng",
      branchId: unit.branch_id ? String(unit.branch_id) : String(branches[0]?.id || ""),
      departmentId: unit.department_id ? String(unit.department_id) : "",
    });
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editForm.name.trim() || savingEdit) {
      toast.error("Vui lòng nhập tên đơn vị.");
      return;
    }
    setSavingEdit(true);
    try {
      if (unitType === "branches") {
        await adminService.updateBranch(unit.id, {
          name: editForm.name.trim(),
          address: editForm.detail.trim(),
          phone: editForm.phone.replace(/\s+/g, "").trim(),
        });
      } else if (unitType === "departments") {
        await adminService.updateDepartment(unit.id, {
          name: editForm.name.trim(),
          type: editForm.departmentType || "Lâm sàng",
          description: editForm.detail.trim() || "Chuyên khoa lâm sàng",
          branch_id: Number(editForm.branchId || 1),
        });
      } else {
        const payload = { name: editForm.name.trim() };
        if (editForm.departmentId) payload.department_id = Number(editForm.departmentId);
        await adminService.updateRoom(unit.id, payload);
      }
      toast.success("Đã cập nhật thông tin đơn vị.");
      setShowEditModal(false);
      await loadData();
    } catch {
      // Handled by apiClient
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="admin-directory admin-identity space-y-6">
      {/* Hero Banner */}
      <div className="base-hero">
        <div className="base-hero-content">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="base-tag bg-[var(--dm-soft)] text-[var(--dm-accent)] base-mono font-bold">
                {unitMeta.code}
              </span>
              <span className="base-tag bg-[var(--dm-soft)] text-[var(--dm-accent)] font-semibold">
                {unitMeta.label}
              </span>
            </div>
            <h1 className="base-hero-title">{unit.name}</h1>
          </div>

          <div className="base-hero-actions flex-wrap">
            <button
              type="button"
              onClick={openEdit}
              className="base-btn-hero-accent cursor-pointer"
            >
              <Pencil size={17} aria-hidden />
              <span>Chỉnh sửa</span>
            </button>
          </div>
        </div>
      </div>

      {/* Unit Info Card */}
      <section className="ds-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--base-border-opaque)]">
          <div className="flex items-center gap-2.5">
            <Building2 size={18} aria-hidden />
            <h2 className="base-heading-h4 text-[var(--hospital-navy)]">Thông tin đơn vị</h2>
          </div>
          <UnitStatus unit={unit} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
          <div>
            <span className="text-xs text-[var(--base-content-secondary)] block">Mã định danh</span>
            <strong className="base-mono text-[var(--hospital-navy)] font-bold">{unitMeta.code}</strong>
          </div>

          {unitType === "branches" && (
            <>
              <div>
                <span className="text-xs text-[var(--base-content-secondary)] block">Hotline liên hệ</span>
                <Tooltip content={unit.phone || undefined}>
                  <strong className="base-mono text-[var(--base-content-primary)]">{unit.phone || "—"}</strong>
                </Tooltip>
              </div>
              <div>
                <span className="text-xs text-[var(--base-content-secondary)] block">Địa chỉ trụ sở</span>
                <Tooltip content={unit.address || undefined}>
                  <span className="font-medium text-[var(--base-content-primary)]">{unit.address || "—"}</span>
                </Tooltip>
              </div>
            </>
          )}

          {unitType === "departments" && (
            <>
              <div>
                <span className="text-xs text-[var(--base-content-secondary)] block">Phân loại khoa</span>
                <StatusBadge variant="info" label={unit.type || "Lâm sàng"} />
              </div>
              <div>
                <span className="text-xs text-[var(--base-content-secondary)] block">Trực thuộc cơ sở</span>
                {parentBranch ? (
                  <Tooltip content={parentBranch.name}>
                    <Link
                      to={withSource(`/admin/topology/branches/${parentBranch.id}`)}
                      className="font-semibold text-[var(--hospital-blue)] hover:underline"
                    >
                      {parentBranch.name}
                    </Link>
                  </Tooltip>
                ) : (
                  <span>{getBranchName(unit.branch_id)}</span>
                )}
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <span className="text-xs text-[var(--base-content-secondary)] block">Mô tả lâm sàng</span>
                <Tooltip content={unit.description || undefined}>
                  <span className="font-medium text-[var(--base-content-primary)]">
                    {unit.description || "Chuyên khoa lâm sàng"}
                  </span>
                </Tooltip>
              </div>
            </>
          )}

          {unitType === "rooms" && (
            <>
              <div>
                <span className="text-xs text-[var(--base-content-secondary)] block">Khoa phụ trách</span>
                {parentDept ? (
                  <Tooltip content={parentDept.name}>
                    <Link
                      to={withSource(`/admin/topology/departments/${parentDept.id}`)}
                      className="font-semibold text-[var(--hospital-blue)] hover:underline"
                    >
                      {parentDept.name}
                    </Link>
                  </Tooltip>
                ) : (
                  <span>{getDeptName(unit.department_id)}</span>
                )}
              </div>
              <div>
                <span className="text-xs text-[var(--base-content-secondary)] block">Cơ sở trực thuộc</span>
                {parentBranch ? (
                  <Tooltip content={parentBranch.name}>
                    <Link
                      to={withSource(`/admin/topology/branches/${parentBranch.id}`)}
                      className="font-semibold text-[var(--hospital-blue)] hover:underline"
                    >
                      {parentBranch.name}
                    </Link>
                  </Tooltip>
                ) : (
                  <span>{getBranchName(unit.branch_id)}</span>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Child Departments (for Branch) */}
      {unitType === "branches" && (
        <section className="ds-card overflow-hidden">
          <div className="base-card-header flex items-center justify-between">
            <h2 className="base-card-title">Khoa chuyên môn trực thuộc</h2>
          </div>
          {childDepts.length === 0 ? (
            <div className="p-6">
              <EmptyState icon="health" title="Chưa có khoa trực thuộc" />
            </div>
          ) : (
            <div className="overflow-x-auto base-table-container">
              <table className="base-table w-full min-w-[780px]">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">Mã khoa</th>
                    <th className="whitespace-nowrap">Tên khoa chuyên môn</th>
                    <th className="whitespace-nowrap">Phân loại</th>
                    <th className="whitespace-nowrap">Mô tả lâm sàng</th>
                    <th className="text-right w-16 whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                  </tr>
                </thead>
                <tbody>
                  {childDepts.map((d) => (
                    <tr key={d.id} className="hover:bg-[#F5F8FD] ds-transition">
                      <td data-field="Mã khoa" className="base-mono font-bold text-[var(--base-brand-navy)] whitespace-nowrap">
                        KH-{String(d.id).padStart(3, "0")}
                      </td>
                      <td data-field="Tên khoa chuyên môn" className="font-bold text-gray-900 whitespace-nowrap">
                        <TruncatedText text={d.name} maxWidthClass="max-w-[230px]" />
                      </td>
                      <td data-field="Phân loại" className="whitespace-nowrap">
                        <StatusBadge variant="info" label={d.type || "Lâm sàng"} />
                      </td>
                      <td data-field="Mô tả lâm sàng" className="text-gray-700 whitespace-nowrap">
                        <TruncatedText text={d.description || "Chuyên khoa lâm sàng"} maxWidthClass="max-w-[240px]" />
                      </td>
                      <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                        <RecordDetailAction code={d.id} to={withSource(`/admin/topology/departments/${d.id}`)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Child Rooms (for Branch or Department) */}
      {(unitType === "branches" || unitType === "departments") && (
        <section className="ds-card overflow-hidden">
          <div className="base-card-header flex items-center justify-between">
            <h2 className="base-card-title">Phòng trực thuộc</h2>
          </div>
          {childRooms.length === 0 ? (
            <div className="p-6">
              <EmptyState icon="element-plus" title="Chưa có phòng khám trực thuộc" />
            </div>
          ) : (
            <div className="overflow-x-auto base-table-container">
              <table className="base-table w-full min-w-[740px]">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">Mã phòng</th>
                    <th className="whitespace-nowrap">Tên phòng khám</th>
                    <th className="whitespace-nowrap">Khoa phụ trách</th>
                    <th className="whitespace-nowrap">Trạng thái</th>
                    <th className="text-right w-16 whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                  </tr>
                </thead>
                <tbody>
                  {childRooms.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F5F8FD] ds-transition">
                      <td data-field="Mã phòng" className="base-mono font-bold text-[var(--base-brand-navy)] whitespace-nowrap">
                        PK-{String(r.id).padStart(3, "0")}
                      </td>
                      <td data-field="Tên phòng khám" className="font-bold text-gray-900 whitespace-nowrap">
                        <TruncatedText text={r.name} maxWidthClass="max-w-[240px]" />
                      </td>
                      <td data-field="Khoa phụ trách" className="text-gray-700 whitespace-nowrap">
                        <TruncatedText text={getDeptName(r.department_id)} maxWidthClass="max-w-[220px]" />
                      </td>
                      <td data-field="Trạng thái" className="whitespace-nowrap">
                        <UnitStatus unit={r} />
                      </td>
                      <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                        <RecordDetailAction code={r.id} to={withSource(`/admin/topology/rooms/${r.id}`)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Assigned Staff Table (All Unit Types) */}
      <section className="ds-card overflow-hidden">
        <div className="base-card-header flex items-center justify-between">
          <h2 className="base-card-title">Nhân sự tại đơn vị</h2>
        </div>
        {staffUsers.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon="profile-2user"
              title="Chưa có nhân sự được phân công"
            />
          </div>
        ) : (
          <div className="overflow-x-auto base-table-container">
            <table className="base-table w-full min-w-[820px]">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Mã định danh</th>
                  <th className="whitespace-nowrap">Họ và tên</th>
                  <th className="whitespace-nowrap">Số điện thoại</th>
                  <th className="whitespace-nowrap">Chuyên khoa / Vai trò</th>
                  <th className="whitespace-nowrap">Trạng thái</th>
                  <th className="text-right w-16 whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {staffUsers.map((st) => {
                  const code =
                    st.employee_code ||
                    (Number(st.role_id) === 2 ? `BS-${st.user_id}` : `AD-${st.user_id}`);
                  const stActive = Number(st.is_active ?? 1) === 1;
                  return (
                    <tr key={st.user_id} className="hover:bg-[#F5F8FD] ds-transition">
                      <td data-field="Mã định danh" className="base-mono font-bold text-[var(--base-brand-navy)] whitespace-nowrap">
                        {code}
                      </td>
                      <td data-field="Họ và tên" className="font-bold text-gray-900 whitespace-nowrap">
                        <TruncatedText text={st.full_name} maxWidthClass="max-w-[200px]" />
                      </td>
                      <td data-field="Số điện thoại" className="base-mono text-gray-700 whitespace-nowrap">{st.phone || "—"}</td>
                      <td data-field="Chuyên khoa / Vai trò" className="text-gray-700 whitespace-nowrap">
                        <TruncatedText text={st.specialty || "Bác sĩ lâm sàng"} maxWidthClass="max-w-[210px]" />
                      </td>
                      <td data-field="Trạng thái" className="whitespace-nowrap">
                        <StatusBadge
                          variant={stActive ? "active" : "inactive"}
                          label={stActive ? "Hoạt động" : "Tạm khóa"}
                          dot
                        />
                      </td>
                      <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                        <RecordDetailAction code={st.user_id} to={withSource(`/admin/users/${st.user_id}`)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Medical Records at Room (for Room only) */}
      {unitType === "rooms" && (
        <section className="ds-card overflow-hidden">
          <div className="base-card-header flex items-center justify-between">
            <h2 className="base-card-title">Bệnh án tại phòng</h2>
          </div>
          {roomRecords.length === 0 ? (
            <div className="p-6">
              <EmptyState icon="document-text" title="Chưa có hồ sơ khám tại phòng" />
            </div>
          ) : (
            <div className="overflow-x-auto base-table-container">
              <table className="base-table w-full min-w-[780px]">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">Mã bệnh án</th>
                    <th className="whitespace-nowrap">Bệnh nhân</th>
                    <th className="whitespace-nowrap">Thể bệnh</th>
                    <th className="whitespace-nowrap">Bác sĩ phụ trách</th>
                    <th className="whitespace-nowrap">Trạng thái</th>
                    <th className="sticky-action-col whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {roomRecords.map((r) => {
                    const cMeta = getClinicalTypeMeta(r.clinical_type || r.loai_benh_an);
                    return (
                      <tr key={r.medical_record_id} className="hover:bg-[#F5F8FD] ds-transition">
                        <td data-field="Mã bệnh án" className="base-mono font-bold text-[var(--base-brand-navy)] whitespace-nowrap">
                          {r.record_code || `HS-${r.medical_record_id}`}
                        </td>
                        <td data-field="Bệnh nhân" className="font-bold text-gray-900 whitespace-nowrap">
                          <TruncatedText text={r.patient_name} maxWidthClass="max-w-[200px]" />
                        </td>
                        <td data-field="Thể bệnh" className="whitespace-nowrap">
                          <StatusBadge variant={cMeta.variant} label={cMeta.label} />
                        </td>
                        <td data-field="Bác sĩ phụ trách" className="text-gray-700 whitespace-nowrap">
                          <TruncatedText
                            text={r.assigned_doctor_name || "Chưa phân công"}
                            maxWidthClass="max-w-[190px]"
                          />
                        </td>
                        <td data-field="Trạng thái" className="whitespace-nowrap">
                          <RecordStatus status={r.status} />
                        </td>
                        <td data-field="Thao tác" className="sticky-action-col whitespace-nowrap"><RecordDetailAction code={r.record_code || `HS-${r.medical_record_id}`} to={withSource(`/admin/records/${r.medical_record_id}`)} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Modal: Chỉnh sửa đơn vị */}
      <Modal
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={`Chỉnh sửa ${unitMeta.label.toLowerCase()} (${unitMeta.code})`}
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={savingEdit} onClick={() => setShowEditModal(false)}>
              Hủy
            </Button>
            <Button type="submit" form="topology-detail-edit-form" variant="primary" loading={savingEdit} leadingIcon="tick-circle">
              Lưu thay đổi
            </Button>
          </>
        }
      >
        <form id="topology-detail-edit-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label htmlFor="td-edit-name" className="block base-label mb-1">
              Tên đơn vị <span className="text-red-500">*</span>
            </label>
            <input
              id="td-edit-name"
              type="text"
              required
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className="base-input text-sm"
            />
          </div>

          {unitType === "branches" && (
            <>
              <div>
                <label htmlFor="td-edit-address" className="block base-label mb-1">
                  Địa chỉ trụ sở
                </label>
                <input
                  id="td-edit-address"
                  type="text"
                  value={editForm.detail}
                  onChange={(e) => setEditForm({ ...editForm, detail: e.target.value })}
                  className="base-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="td-edit-phone" className="block base-label mb-1">
                  Hotline liên hệ
                </label>
                <input
                  id="td-edit-phone"
                  type="text"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="base-input text-sm base-mono"
                />
              </div>
            </>
          )}

          {unitType === "departments" && (
            <>
              <Select
                label="Trực thuộc cơ sở"
                searchable
                value={editForm.branchId}
                onChange={(e) => setEditForm({ ...editForm, branchId: e.target.value })}
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
              <Select
                label="Phân loại khoa"
                value={editForm.departmentType}
                onChange={(e) => setEditForm({ ...editForm, departmentType: e.target.value })}
              >
                {DEPT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
              <div>
                <label htmlFor="td-edit-desc" className="block base-label mb-1">
                  Mô tả lâm sàng
                </label>
                <input
                  id="td-edit-desc"
                  type="text"
                  value={editForm.detail}
                  onChange={(e) => setEditForm({ ...editForm, detail: e.target.value })}
                  className="base-input text-sm"
                />
              </div>
            </>
          )}

          {unitType === "rooms" && (
            <Select
              label="Khoa phụ trách"
              searchable
              value={editForm.departmentId}
              onChange={(e) => setEditForm({ ...editForm, departmentId: e.target.value })}
            >
              <option value="">-- Chưa phân khoa --</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({getBranchName(d.branch_id)})
                </option>
              ))}
            </Select>
          )}

        </form>
      </Modal>
    </div>
  );
}
