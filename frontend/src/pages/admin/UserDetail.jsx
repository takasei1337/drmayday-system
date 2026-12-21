import { Pencil, ArrowRight } from "lucide-react";
import "./AdminDirectory.css";
import RecordDetailAction from "../../components/common/RecordDetailAction";
import { relatedRows } from "./relatedRows";
import { useState, useEffect, useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { adminService, getStoredUser, medicalRecordService } from "../../services";
import { RecordStatus } from "./AdminStatus";
import { withSource } from "../../utils/navigation";
import {
  Button,
  ConfirmDialog,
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

function getRoleMeta(roleId) {
  const r = Number(roleId);
  if (r === 1) return { label: "Quản trị", prefix: "AD", variant: "info" };
  if (r === 2) return { label: "Bác sĩ", prefix: "BS", variant: "active" };
  return { label: "Bệnh nhân", prefix: "BN", variant: "neutral" };
}

function formatGender(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (["male", "nam"].includes(s)) return "Nam";
  if (["female", "nu", "nữ"].includes(s)) return "Nữ";
  return "—";
}

export default function UserDetail() {
  const { userId } = useParams();
  return <UserDetailPanel key={userId} />;
}

function UserDetailPanel() {
  const { userId } = useParams();
  const currentUser = getStoredUser();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [records, setRecords] = useState([]);

  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    full_name: "",
    gender: "female",
    role_id: 2,
    is_active: true,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [showAssignModal, setShowAssignModal] = useState(false);
  const [confirmToggleOpen, setConfirmToggleOpen] = useState(false);
  const [assignment, setAssignment] = useState({
    branch_id: "",
    department_id: "",
    room_id: "",
  });
  const [assigning, setAssigning] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [userRes, brList, dpList, rmList] = await Promise.all([
        adminService.getUserById(userId, { silent: true }),
        adminService.listBranches({ silent: true }).catch(() => []),
        adminService.listDepartments({}, { silent: true }).catch(() => []),
        adminService.listRooms({}, { silent: true }).catch(() => []),
      ]);
      setUser(userRes);
      setBranches(brList || []);
      setDepartments(dpList || []);
      setRooms(rmList || []);
      const uidNum = Number(userId);
      const related = [];
      if (Number(userRes?.role_id) === 4) {
        const history = await medicalRecordService.getPatientHistory(uidNum, { silent: true });
        related.push(...history.filter(r => r.patient_id == null || Number(r.patient_id) === uidNum));
      } else if (Number(userRes?.role_id) === 2) {
        const assigned = await relatedRows(
          params => medicalRecordService.listRecords(params, { silent: true }),
          record => Number(record.assigned_doctor_id) === uidNum
        );
        related.push(...assigned);
      }
      setRecords(related);
    } catch (err) {
      setUser(null);
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  if (loading) {
    return <DetailSkeleton />;
  }

  if (error || !user) {
    return (
      <div className="space-y-5">
        <div className="ds-card p-6">
          {error ? (
            <LoadState error={error} retry={loadDetail} />
          ) : (
            <EmptyState
              icon="user-remove"
              title="Không tìm thấy tài khoản"
              description="Tài khoản không tồn tại hoặc đã bị xóa khỏi hệ thống."
            />
          )}
        </div>
      </div>
    );
  }

  const roleMeta = getRoleMeta(user.role_id);
  const employeeCode = user.employee_code || `${roleMeta.prefix}-${user.user_id}`;
  const isActive = Number(user.is_active ?? 1) === 1;
  const isSelf = Number(currentUser?.user_id) === Number(user.user_id);

  const branchObj = branches.find((b) => Number(b.id) === Number(user.branch_id)) || null;
  const deptObj = departments.find((d) => Number(d.id) === Number(user.department_id)) || null;
  const roomObj = rooms.find((r) => Number(r.id) === Number(user.room_id)) || null;

  const openEditModal = () => {
    setEditForm({
      full_name: user.full_name || "",
      gender: ["male", "nam"].includes(String(user.gender || "").toLowerCase()) ? "male" : "female",
      role_id: Number(user.role_id || 2),
      is_active: isActive,
    });
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editForm.full_name.trim() || savingEdit) {
      toast.error("Họ và tên không được để trống.");
      return;
    }
    setSavingEdit(true);
    try {
      const payload = {
        full_name: editForm.full_name.trim(),
        gender: editForm.gender,
        is_active: editForm.is_active ? 1 : 0,
      };
      if (Number(user.role_id) !== 4) {
        payload.role_id = Number(editForm.role_id);
      }
      await adminService.updateUser(user.user_id, payload);
      toast.success("Đã cập nhật thông tin tài khoản.");
      setShowEditModal(false);
      await loadDetail();
    } catch {
      // Handled by apiClient
    } finally {
      setSavingEdit(false);
    }
  };

  const openAssignModal = () => {
    const initBranch = Number(user.branch_id || branches[0]?.id || 1);
    const branchDepts = departments.filter((d) => Number(d.branch_id) === initBranch);
    const initDept =
      branchDepts.find((d) => Number(d.id) === Number(user.department_id))?.id ||
      branchDepts[0]?.id ||
      "";
    const matchingRooms = rooms.filter(
      (r) =>
        Number(r.department_id) === Number(initDept) ||
        (r.department_id == null && Number(r.branch_id) === initBranch)
    );
    const initRoom = matchingRooms.find((r) => Number(r.id) === Number(user.room_id))?.id || "";
    setAssignment({
      branch_id: initBranch,
      department_id: initDept,
      room_id: initRoom,
    });
    setShowAssignModal(true);
  };

  const handleBranchSelect = (newBranchId) => {
    const bId = Number(newBranchId);
    const branchDepts = departments.filter((d) => Number(d.branch_id) === bId);
    const firstDept = branchDepts[0]?.id || "";
    const matchingRooms = rooms.filter(
      (r) =>
        (firstDept && Number(r.department_id) === Number(firstDept)) ||
        (r.department_id == null && Number(r.branch_id) === bId)
    );
    setAssignment({
      branch_id: bId,
      department_id: firstDept,
      room_id: matchingRooms[0]?.id || "",
    });
  };

  const handleDeptSelect = (newDeptId) => {
    const dId = Number(newDeptId);
    const matchingRooms = rooms.filter(
      (r) =>
        Number(r.department_id) === dId ||
        (r.department_id == null && Number(r.branch_id) === Number(assignment.branch_id))
    );
    setAssignment({
      ...assignment,
      department_id: dId,
      room_id: matchingRooms[0]?.id || "",
    });
  };

  const handleSaveAssign = async (e) => {
    e.preventDefault();
    if (assigning || !assignment.branch_id || !assignment.department_id) return;
    setAssigning(true);
    try {
      await adminService.assignStaff(user.user_id, {
        branch_id: Number(assignment.branch_id),
        department_id: Number(assignment.department_id),
        room_id: assignment.room_id ? Number(assignment.room_id) : null,
      });
      toast.success("Đã cập nhật phân công công tác.");
      setShowAssignModal(false);
      await loadDetail();
    } catch {
      // Handled by apiClient
    } finally {
      setAssigning(false);
    }
  };

  const handleToggleActive = () => {
    if (updatingStatus || isSelf) return;
    setConfirmToggleOpen(true);
  };

  const confirmToggleActive = async () => {
    if (updatingStatus || isSelf) return;
    setUpdatingStatus(true);
    try {
      await adminService.updateUser(user.user_id, { is_active: isActive ? 0 : 1 });
      toast.success(isActive ? "Đã tạm khóa tài khoản." : "Đã kích hoạt lại tài khoản.");
      setConfirmToggleOpen(false);
      await loadDetail();
    } catch {
      // Handled by apiClient
    } finally {
      setUpdatingStatus(false);
    }
  };

  const availableDepts = departments.filter(
    (d) => Number(d.branch_id) === Number(assignment.branch_id)
  );
  const availableRooms = rooms.filter(
    (r) =>
      (assignment.department_id && Number(r.department_id) === Number(assignment.department_id)) ||
      (r.department_id == null && Number(r.branch_id) === Number(assignment.branch_id))
  );

  return (
    <div className="admin-directory admin-identity space-y-6">
      {/* Hero Banner */}
      <div className="base-hero">
        <div className="base-hero-content">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="base-tag bg-[var(--dm-soft)] text-[var(--dm-accent)] base-mono font-bold">
                {employeeCode}
              </span>
              <span className="base-tag bg-[var(--dm-soft)] text-[var(--dm-accent)] font-semibold">
                {roleMeta.label}
              </span>
            </div>
            <h1 className="base-hero-title">{user.full_name || "Người dùng"}</h1>
          </div>

          <div className="base-hero-actions flex-wrap">
            <button
              type="button"
              onClick={openEditModal}
              className="base-btn-hero-accent cursor-pointer"
            >
              <Pencil size={17} aria-hidden />
              <span>Chỉnh sửa</span>
            </button>
          </div>
        </div>
      </div>

      {/* Identity & Unit Assignment Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="ds-card p-6 lg:col-span-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--base-border-opaque)]">
            <h2 className="base-heading-h4 text-[var(--hospital-navy)]">Thông tin tài khoản</h2>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                variant={isActive ? "active" : "inactive"}
                label={isActive ? "Hoạt động" : "Tạm khóa"}
                dot
              />
              {!isSelf && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={updatingStatus}
                  leadingIcon={isActive ? "lock" : "unlock"}
                  onClick={handleToggleActive}
                >
                  {isActive ? "Tạm khóa" : "Kích hoạt"}
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <span className="text-xs text-[var(--base-content-secondary)] block">Số điện thoại</span>
              <Tooltip content={user.phone || undefined}>
                <strong className="base-mono text-[var(--base-content-primary)]">{user.phone || "—"}</strong>
              </Tooltip>
            </div>
            <div>
              <span className="text-xs text-[var(--base-content-secondary)] block">Giới tính</span>
              <span className="font-medium text-[var(--base-content-primary)]">{formatGender(user.gender)}</span>
            </div>
            {Number(user.role_id) !== 4 && user.specialty && (
              <div>
                <span className="text-xs text-[var(--base-content-secondary)] block">Chuyên môn</span>
                <Tooltip content={user.specialty}>
                  <span className="font-medium">{user.specialty}</span>
                </Tooltip>
              </div>
            )}

            {Number(user.role_id) === 4 && (
              <>
                <div>
                  <span className="text-xs text-[var(--base-content-secondary)] block">{user.date_of_birth ? "Ngày sinh" : "Năm sinh"}</span>
                  <span className="base-mono font-medium text-[var(--base-content-primary)]">
                    {user.date_of_birth?.slice(0, 10).split("-").reverse().join("/") || user.year_of_birth || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[var(--base-content-secondary)] block">Số thẻ BHYT</span>
                  <Tooltip content={user.health_insurance_number || undefined}>
                    <span className="base-mono font-medium text-[var(--base-content-primary)]">
                      {user.health_insurance_number || "Chưa cập nhật"}
                    </span>
                  </Tooltip>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-xs text-[var(--base-content-secondary)] block">Địa chỉ</span>
                  <Tooltip
                    content={
                      [user.hamlet_address, user.commune_address, user.city_address]
                        .filter(Boolean)
                        .join(", ") || undefined
                    }
                  >
                    <span className="font-medium text-[var(--base-content-primary)]">
                      {[user.hamlet_address, user.commune_address, user.city_address].filter(Boolean).join(", ") || "—"}
                    </span>
                  </Tooltip>
                </div>
                <div>
                  <span className="text-xs text-[var(--base-content-secondary)] block">Người liên hệ khẩn cấp</span>
                  <Tooltip content={user.next_of_kin_name || undefined}>
                    <span className="font-medium text-[var(--base-content-primary)]">
                      {user.next_of_kin_name || "—"}
                    </span>
                  </Tooltip>
                </div>
                <div>
                  <span className="text-xs text-[var(--base-content-secondary)] block">SĐT người liên hệ</span>
                  <Tooltip content={user.next_of_kin_phone || undefined}>
                    <span className="base-mono font-medium text-[var(--base-content-primary)]">
                      {user.next_of_kin_phone || "—"}
                    </span>
                  </Tooltip>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="ds-card p-6 lg:col-span-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--base-border-opaque)]">
            <h2 className="base-heading-h4 text-[var(--hospital-navy)]">
              {Number(user.role_id) === 4 ? "Tóm tắt hồ sơ" : "Đơn vị công tác"}
            </h2>
            {Number(user.role_id) !== 4 && (
              <Button size="sm" variant="secondary" leadingIcon="routing" onClick={openAssignModal}>
                Phân công
              </Button>
            )}
          </div>

          {Number(user.role_id) === 4 ? (
            <div className="space-y-3 text-sm">
              <div className="p-4 rounded-[12px] bg-[var(--surface-page)] border border-[var(--base-border-opaque)] flex items-center justify-between">
                <span className="text-[var(--base-content-secondary)]">Tổng số bệnh án đã tạo</span>
                <strong className="base-mono text-lg font-bold text-[var(--hospital-navy)]">
                  {records.length}
                </strong>
              </div>
              <div className="p-4 rounded-[12px] bg-[var(--surface-page)] border border-[var(--base-border-opaque)] flex items-center justify-between">
                <span className="text-[var(--base-content-secondary)]">Bệnh án đang điều trị</span>
                <strong className="base-mono text-lg font-bold text-[var(--hospital-blue)]">
                  {records.filter((r) => r.status === "in_progress").length}
                </strong>
              </div>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="p-3.5 rounded-[12px] bg-[var(--surface-page)] border border-[var(--base-border-opaque)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs text-[var(--base-content-secondary)] block">Cơ sở bệnh viện</span>
                  <Tooltip content={branchObj?.name}>
                    <strong className="text-[var(--base-content-primary)]">
                      {branchObj ? branchObj.name : "Chưa phân công"}
                    </strong>
                  </Tooltip>
                  {branchObj?.address && (
                    <span className="text-xs text-[var(--base-content-secondary)] block mt-0.5">
                      {branchObj.address}
                    </span>
                  )}
                </div>
                {branchObj && (
                  <Link
                    to={withSource(`/admin/topology/branches/${branchObj.id}`)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--hospital-blue)] hover:underline shrink-0"
                  >
                    <span>Xem</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                )}
              </div>

              <div className="p-3.5 rounded-[12px] bg-[var(--surface-page)] border border-[var(--base-border-opaque)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs text-[var(--base-content-secondary)] block">Khoa chuyên môn</span>
                  <Tooltip content={deptObj?.name}>
                    <strong className="text-[var(--base-content-primary)]">
                      {deptObj ? deptObj.name : "Chưa phân khoa"}
                    </strong>
                  </Tooltip>
                </div>
                {deptObj && (
                  <Link
                    to={withSource(`/admin/topology/departments/${deptObj.id}`)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--hospital-blue)] hover:underline shrink-0"
                  >
                    <span>Xem</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                )}
              </div>

              <div className="p-3.5 rounded-[12px] bg-[var(--surface-page)] border border-[var(--base-border-opaque)] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs text-[var(--base-content-secondary)] block">Phòng khám / Chức năng</span>
                  <Tooltip content={roomObj?.name}>
                    <strong className="text-[var(--base-content-primary)]">
                      {roomObj ? roomObj.name : "Chưa phân phòng"}
                    </strong>
                  </Tooltip>
                </div>
                {roomObj && (
                  <Link
                    to={withSource(`/admin/topology/rooms/${roomObj.id}`)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--hospital-blue)] hover:underline shrink-0"
                  >
                    <span>Xem</span>
                    <ArrowRight size={17} aria-hidden />
                  </Link>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Related Medical Records Table (Doctors & Patients) */}
      {(Number(user.role_id) === 2 || Number(user.role_id) === 4) && (
        <section className="ds-card overflow-hidden">
          <div className="base-card-header flex items-center justify-between">
            <h2 className="base-card-title">
              {Number(user.role_id) === 2 ? "Hồ sơ bệnh án đang phụ trách" : "Lịch sử hồ sơ bệnh án"}
            </h2>
          </div>

          {records.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon="document-text"
                title="Chưa có hồ sơ bệnh án liên quan"
              />
            </div>
          ) : (
            <div className="overflow-x-auto base-table-container">
              <table className="base-table w-full min-w-[820px]">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap">Mã hồ sơ</th>
                    <th className="whitespace-nowrap">
                      {Number(user.role_id) === 2 ? "Bệnh nhân" : "Bác sĩ phụ trách"}
                    </th>
                    <th className="whitespace-nowrap">Thể bệnh</th>
                    <th className="whitespace-nowrap">UAS7 (0–42)</th>
                    <th className="whitespace-nowrap">Trạng thái</th>
                    <th className="whitespace-nowrap">Ngày tạo</th>
                    <th className="sticky-action-col whitespace-nowrap">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => {
                    const cMeta = getClinicalTypeMeta(r.clinical_type || r.loai_benh_an);
                    return (
                      <tr key={r.medical_record_id} className="hover:bg-[#F5F8FD] ds-transition">
                        <td data-field="Mã hồ sơ" className="base-mono font-bold text-[var(--base-brand-navy)] whitespace-nowrap">
                          {r.record_code || `HS-${r.medical_record_id}`}
                        </td>
                        <td data-field={Number(user.role_id) === 2 ? "Bệnh nhân" : "Bác sĩ phụ trách"} className="font-semibold text-gray-900 whitespace-nowrap">
                          <TruncatedText
                            text={
                              Number(user.role_id) === 2
                                ? r.patient_name || `BN-${r.patient_id}`
                                : r.assigned_doctor_name || "Chưa phân công"
                            }
                            maxWidthClass="max-w-[200px]"
                          />
                        </td>
                        <td data-field="Thể bệnh" className="whitespace-nowrap">
                          <StatusBadge variant={cMeta.variant} label={cMeta.label} />
                        </td>
                        <td data-field="UAS7 (0–42)" className="base-mono font-bold text-gray-800 whitespace-nowrap">
                          {r.uas7_total !== null && r.uas7_total !== undefined ? `${r.uas7_total} / 42` : "—"}
                        </td>
                        <td data-field="Trạng thái" className="whitespace-nowrap">
                          <RecordStatus status={r.status} />
                        </td>
                        <td data-field="Ngày tạo" className="base-mono text-gray-700 whitespace-nowrap">
                          {r.created_at ? (
                            <Tooltip content={new Date(r.created_at).toLocaleString("vi-VN")}>
                              <span>{new Date(r.created_at).toLocaleDateString("vi-VN")}</span>
                            </Tooltip>
                          ) : (
                            "—"
                          )}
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

      {/* Modal: Chỉnh sửa tài khoản */}
      <Modal
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={`Chỉnh sửa tài khoản (${employeeCode})`}
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={savingEdit} onClick={() => setShowEditModal(false)}>
              Hủy
            </Button>
            <Button type="submit" form="user-detail-edit-form" variant="primary" loading={savingEdit} leadingIcon="tick-circle">
              Lưu thay đổi
            </Button>
          </>
        }
      >
        <form id="user-detail-edit-form" onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label htmlFor="ud-edit-name" className="block base-label mb-1">
              Họ và tên <span className="text-red-500">*</span>
            </label>
            <input
              id="ud-edit-name"
              type="text"
              required
              value={editForm.full_name}
              onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
              className="base-input text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Giới tính"
              value={editForm.gender}
              onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
            >
              <option value="female">Nữ</option>
              <option value="male">Nam</option>
            </Select>

            {Number(user.role_id) !== 4 && (
              <Select
                label="Vai trò"
                disabled={isSelf}
                value={editForm.role_id}
                onChange={(e) => setEditForm({ ...editForm, role_id: Number(e.target.value) })}
              >
                <option value={1}>Quản trị</option>
                <option value={2}>Bác sĩ</option>
              </Select>
            )}
          </div>

        </form>
      </Modal>

      {/* Modal: Phân công công tác */}
      <Modal
        open={showAssignModal}
        onClose={() => setShowAssignModal(false)}
        title={`Phân công công tác (${employeeCode})`}
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={assigning} onClick={() => setShowAssignModal(false)}>
              Hủy
            </Button>
            <Button type="submit" form="user-detail-assign-form" variant="primary" loading={assigning} leadingIcon="tick-circle">
              Lưu phân công
            </Button>
          </>
        }
      >
        <form id="user-detail-assign-form" onSubmit={handleSaveAssign} className="space-y-4">
          <Select
            label="Cơ sở bệnh viện"
            searchable
            value={assignment.branch_id}
            onChange={(e) => handleBranchSelect(e.target.value)}
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>

          <Select
            label="Khoa chuyên môn"
            searchable
            value={assignment.department_id}
            onChange={(e) => handleDeptSelect(e.target.value)}
          >
            {availableDepts.length === 0 ? (
              <option value="">Chưa có khoa trực thuộc</option>
            ) : (
              availableDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))
            )}
          </Select>

          <Select
            label="Phòng khám / Chức năng"
            searchable
            value={assignment.room_id}
            onChange={(e) => setAssignment({ ...assignment, room_id: e.target.value })}
          >
            <option value="">-- Không chỉ định phòng --</option>
            {availableRooms.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </Select>

        </form>
      </Modal>

      <ConfirmDialog
        open={confirmToggleOpen}
        onClose={() => !updatingStatus && setConfirmToggleOpen(false)}
        onConfirm={confirmToggleActive}
        title={isActive ? "Xác nhận tạm khóa tài khoản" : "Xác nhận kích hoạt tài khoản"}
        message={`${isActive ? "Tạm khóa" : "Kích hoạt lại"} tài khoản ${employeeCode} của ${user.full_name}?`}
        confirmLabel={isActive ? "Tạm khóa" : "Kích hoạt lại"}
        cancelLabel="Hủy"
        variant={isActive ? "destructive" : "primary"}
        loading={updatingStatus}
      />
    </div>
  );
}
