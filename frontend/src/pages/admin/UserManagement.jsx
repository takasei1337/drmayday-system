import CreatePatient from "./CreatePatient";
import { UserRoundPlus, CircleX } from "lucide-react";
import "./AdminDirectory.css";
import { useList, useResource } from "../../hooks/useList";
import LoadState from "../../components/common/LoadState";
import { useState, useEffect } from "react";
import RecordDetailAction from "../../components/common/RecordDetailAction";
import toast from "react-hot-toast";
import { adminService, getStoredUser } from "../../services";
import { withSource } from "../../utils/navigation";
import Pagination from "../../components/ui/Pagination";
import {
  Avatar,
  FilterPanel,
  TableHeader,
  StatusBadge,
  Select,
  Modal,
  ConfirmDialog,
  ExpandableSearchForm,
  TruncatedText,
  TableSkeleton,
  EmptyState,
  Button,
  PasswordRequirements,
} from "../../components/ui";
import { filterAndRankEndToEnd } from "../../utils/searchUtils";
import { normalizeGender } from "../../utils/filterUtils";
import { evaluatePasswordRules, validateVietnamesePhone } from "../../utils/validationUtils";

export default function UserManagement() {

  const currentUser = getStoredUser();
  const { params, page:currentPage, limit:pageSize, setPage:setCurrentPage, setLimit:setPageSize, change } = useList(5);
  const roleIds = { all:undefined, doctor:2, admin:1, patient:4 };
  const roleFilter = Object.hasOwn(roleIds, params.get("role")) ? params.get("role") : "all";
  const activeFilter = ["active", "inactive"].includes(params.get("active")) ? params.get("active") : "all";
  const genderFilter = ["female", "male"].includes(params.get("gender")) ? params.get("gender") : "all";
  const branchFilter = params.get("branch") || "all";
  const [draft, setDraft] = useState(null);
  const activeFilterCount =
    Number(roleFilter !== "all") +
    Number(activeFilter !== "all") +
    Number(genderFilter !== "all") +
    Number(branchFilter !== "all");
  const hasExtraFilter =
    activeFilter !== "all" || genderFilter !== "all" || branchFilter !== "all";
  const clearFilters = () =>
    change({ role: "", active: "", gender: "", branch: "" });
  const role_id = roleIds[roleFilter];
  const search = params.get("q") || "";
  const setSearch = q => change({q},true);
  const query = search.trim();
  const [debounced,setDebounced] = useState(query);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query),300);
    return () => clearTimeout(timer);
  }, [query]);
  const clientFiltered = Boolean(debounced) || hasExtraFilter;
  const result = useResource(signal => adminService.usersByRole({
    role_id, page:currentPage, limit:pageSize, search:debounced, fetchAll:hasExtraFilter,
  }, {signal, silent:true}), [role_id, clientFiltered, clientFiltered ? 1 : currentPage, clientFiltered ? 100 : pageSize]);
  const topology = useResource(signal => Promise.all([
    adminService.listBranches({signal,silent:true}),
    adminService.listDepartments({}, {signal,silent:true}),
    adminService.listRooms({}, {signal,silent:true}),
  ]), []);
  const [branches = [],departments = [],rooms = []] = topology.data || [];
  const loading = result.loading || Boolean(query) !== Boolean(debounced);
  const loadAll = result.retry;

  // Modal 1: Create New Staff
  const [showModal, setShowModal] = useState(false);
  const [staffPhoneTouched, setStaffPhoneTouched] = useState(false);
  const [staffSubmitted, setStaffSubmitted] = useState(false);
  const [creatingStaff, setCreatingStaff] = useState(false);
  const [newStaff, setNewStaff] = useState({
    name: "",
    phone: "",
    password: "",
    gender: "female",
    role_id: 2,
    branch_id: "",
    department_id: "",
    room_id: "",
  });

  // Modal 2: Edit User Account
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [editForm, setEditForm] = useState({
    full_name: "",
    gender: "female",
    role_id: 2,
    is_active: true,
  });
  const [savingEdit, setSavingEdit] = useState(false);

  // Modal 3: Assign Staff to Topology
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [assignment, setAssignment] = useState({
    branch_id: "",
    department_id: "",
    room_id: "",
  });

  // Confirm delete dialog
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const mappedUsers = (result.data?.items || []).map((u) => {
    return {
      id: u.user_id,
      user_id: u.user_id,
      employee_code:
        u.employee_code ||
        (Number(u.role_id) === 2
          ? `BS-${u.user_id}`
          : Number(u.role_id) === 1
          ? `AD-${u.user_id}`
          : `BN-${u.user_id}`),
      full_name: u.full_name || "Người dùng",
      phone: u.phone || "",
      gender: u.gender || "female",
      role_id: Number(u.role_id),
      role_name: u.role_name,
      roleLabel: ({ 1: "Quản trị", 2: "Bác sĩ", 4: "Bệnh nhân" })[u.role_id] || "Khác",
      branch_id: u.branch_id || null,
      department_id: u.department_id || null,
      room_id: u.room_id || null,
      is_active: Number(u.is_active) === 1,
    };
  });
  const scopedUsers = mappedUsers.filter(
    (st) =>
      (activeFilter === "all" ||
        (activeFilter === "active" ? st.is_active : !st.is_active)) &&
      (genderFilter === "all" || normalizeGender(st.gender) === genderFilter) &&
      (branchFilter === "all" ||
        (branchFilter === "unassigned"
          ? !st.branch_id
          : String(st.branch_id) === branchFilter)),
  );
  const filtered = query
    ? filterAndRankEndToEnd(scopedUsers, search, (st) => [
        st.full_name,
        st.employee_code,
        st.phone,
        st.roleLabel,
      ])
    : scopedUsers;

  const isClientSliced = Boolean(query) || hasExtraFilter;
  const total = isClientSliced ? filtered.length : result.data?.total || 0;
  const paginatedStaffs = isClientSliced
    ? filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
    : mappedUsers;

  const staffPhoneStatus = validateVietnamesePhone(newStaff.phone);
  const staffPwStatus = evaluatePasswordRules(newStaff.password);
  const showStaffPhoneError =
    (staffPhoneTouched || staffSubmitted || (newStaff.phone.trim().length > 0 && /[^\d\s]/.test(newStaff.phone))) &&
    !staffPhoneStatus.isValid;

  const openCreateModal = () => {
    setStaffPhoneTouched(false);
    setStaffSubmitted(false);
    const firstBranchId = branches[0]?.id ? String(branches[0].id) : "";
    const branchDepts = departments.filter((d) => String(d.branch_id) === firstBranchId);
    const firstDeptId = branchDepts[0]?.id ? String(branchDepts[0].id) : "";
    const deptRooms = rooms.filter((r) => String(r.department_id) === firstDeptId);
    const firstRoomId = deptRooms[0]?.id ? String(deptRooms[0].id) : "";
    setNewStaff({
      name: "",
      phone: "",
      password: "",
      gender: "female",
      role_id: 2,
      branch_id: firstBranchId,
      department_id: firstDeptId,
      room_id: firstRoomId,
    });
    setShowModal(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (creatingStaff) return;
    setStaffSubmitted(true);
    const cleanPhone = newStaff.phone.replace(/\s+/g, "").trim();
    if (!newStaff.name.trim()) {
      document.getElementById("um-new-name")?.focus();
      toast.error("Vui lòng nhập họ và tên nhân sự!");
      return;
    }
    if (!staffPhoneStatus.isValid) {
      document.getElementById("um-new-phone")?.focus();
      return;
    }
    if (!staffPwStatus.isValid) {
      document.getElementById("um-new-password")?.focus();
      toast.error("Mật khẩu khởi tạo phải đáp ứng đủ điều kiện bảo mật (tối thiểu 8 ký tự, chữ hoa, chữ thường, số)!");
      return;
    }
    setCreatingStaff(true);
    try {
      const created = await adminService.createUser({
        full_name: newStaff.name.trim(),
        phone: cleanPhone,
        password: newStaff.password,
        gender: newStaff.gender,
        role_id: Number(newStaff.role_id),
        is_active: 1,
      });
      const createdId = created?.user_id;
      let assigned = true;
      if (createdId && Number(newStaff.role_id) !== 4 && newStaff.branch_id && newStaff.department_id) {
        await adminService
          .assignStaff(
            createdId,
            {
              branch_id: Number(newStaff.branch_id),
              department_id: Number(newStaff.department_id),
              room_id: newStaff.room_id ? Number(newStaff.room_id) : null,
            },
            { silent: true }
          )
          .catch(() => { assigned = false; });
      }
      if (assigned) toast.success("Đã tạo tài khoản nhân sự.");
      else toast.error("Đã tạo tài khoản nhưng chưa lưu được phân công công tác.");
      setShowModal(false);
      await loadAll();
    } catch {
      // Handled by interceptor
    } finally {
      setCreatingStaff(false);
    }
  };

  const openEditModal = async (userRow) => {
    try {
      const detail = await adminService.getUserById(userRow.user_id, { silent: true });
      if (detail) {
        setEditingUser(userRow);
        setShowEditModal(true);
        setEditForm({
          full_name: detail.full_name || userRow.full_name || "",
          gender: ["male", "nam"].includes(String(detail.gender || "").toLowerCase()) ? "male" : "female",
          role_id: Number(detail.role_id || userRow.role_id),
          is_active: Number(detail.is_active ?? (userRow.is_active ? 1 : 0)) === 1,
        });
      }
    } catch {
      setShowEditModal(false);
      toast.error("Không tải được chi tiết tài khoản. Vui lòng thử lại.");
    }
  };

  const handleSaveEditUser = async (e) => {
    e.preventDefault();
    if (!editingUser || savingEdit) return;
    if (!editForm.full_name.trim()) {
      document.getElementById("um-edit-name")?.focus();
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
      if (editingUser.role_id !== 4) {
        payload.role_id = Number(editForm.role_id);
      }
      await adminService.updateUser(editingUser.user_id, payload);
      toast.success(`Đã cập nhật thông tin tài khoản`);
      setShowEditModal(false);
      setEditingUser(null);
      await loadAll();
    } catch {
      // Handled by interceptor
    } finally {
      setSavingEdit(false);
    }
  };

  const openAssignModal = async (staff) => {
    let detail = staff;
    try {
      const userDetail = await adminService.getUserById(staff.user_id, { silent: true });
      if (userDetail) detail = { ...staff, ...userDetail };
    } catch {
      return toast.error("Không tải được vị trí công tác.");
    }
    const initBranch = Number(detail.branch_id || branches[0]?.id || 1);
    const branchDepts = departments.filter((d) => Number(d.branch_id) === initBranch);
    const initDept =
      branchDepts.find((d) => Number(d.id) === Number(detail.department_id))?.id ||
      branchDepts[0]?.id ||
      "";
    const matchingRooms = rooms.filter(
      (r) =>
        Number(r.department_id) === Number(initDept) ||
        (r.department_id == null && Number(r.branch_id) === initBranch)
    );
    const initRoom =
      matchingRooms.find((r) => Number(r.id) === Number(detail.room_id))?.id || "";
    setAssignment({
      branch_id: initBranch,
      department_id: initDept,
      room_id: initRoom,
    });
    setSelectedStaff(staff);
    setShowAssignModal(true);
  };

  const handleBranchSelectInAssign = (newBranchId) => {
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

  const handleDeptSelectInAssign = (newDeptId) => {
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

  const [assigning, setAssigning] = useState(false);
  const handleSaveAssignment = async (e) => {
    e.preventDefault();
    if (!selectedStaff || assigning || !assignment.branch_id || !assignment.department_id) return;
    setAssigning(true);
    try {
      await adminService.assignStaff(selectedStaff.user_id, {
        branch_id: Number(assignment.branch_id),
        department_id: Number(assignment.department_id),
        room_id: assignment.room_id ? Number(assignment.room_id) : null,
      });
      toast.success(`Đã cập nhật phân công công tác.`);
      setShowAssignModal(false);
      setSelectedStaff(null);
      await loadAll();
    } catch {
      // Handled by interceptor
    } finally {
      setAssigning(false);
    }
  };

  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [confirmToggleTarget, setConfirmToggleTarget] = useState(null);

  const handleToggleActive = (staff) => {
    if (updatingStatus) return;
    setConfirmToggleTarget(staff);
  };

  const confirmToggleActive = async () => {
    if (!confirmToggleTarget || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      await adminService.updateUser(confirmToggleTarget.user_id, {
        is_active: confirmToggleTarget.is_active ? 0 : 1,
      });
      toast.success(
        confirmToggleTarget.is_active
          ? "Đã tạm khóa tài khoản"
          : "Đã kích hoạt lại tài khoản",
      );
      setConfirmToggleTarget(null);
      await loadAll();
    } catch {
      // Handled by interceptor
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDeleteUserRequest = (staff) => {
    if (staff.role_id === 1) {
      toast.error("Không thể xóa tài khoản Quản trị viên hệ thống!");
      return;
    }
    setConfirmDeleteTarget(staff);
  };

  const confirmDeleteUser = async () => {
    if (!confirmDeleteTarget) return;
    setDeletingUser(true);
    try {
      await adminService.deleteUser(confirmDeleteTarget.user_id);
      toast.success(`Đã xóa tài khoản`);
      setConfirmDeleteTarget(null);
      await loadAll();
    } catch {
      // Handled by interceptor
    } finally {
      setDeletingUser(false);
    }
  };

  const availableDeptsForAssign = departments.filter(
    (d) => Number(d.branch_id) === Number(assignment.branch_id)
  );
  const availableRoomsForAssign = rooms.filter(
    (r) =>
      (assignment.department_id && Number(r.department_id) === Number(assignment.department_id)) ||
      (r.department_id == null && Number(r.branch_id) === Number(assignment.branch_id))
  );

  const staffRoleOptions = [
    { role_id: 1, role_name: "Quản trị" },
    { role_id: 2, role_name: "Bác sĩ" },
  ];

  return (
    <div className="admin-directory base-page-stack">
      {/* Hero Banner */}
      <div className="base-hero">
        <div className="base-hero-content">
          <div>
            <h1 className="base-hero-title">Quản lý người dùng</h1>
          </div>
          <div className="base-hero-actions flex flex-wrap gap-2">
            <CreatePatient onCreated={()=>{change({role:"patient",q:""});result.retry()}}/>
            <button
              type="button"
              onClick={openCreateModal}
              className="base-btn-hero-accent cursor-pointer"
            >
              <UserRoundPlus size={17} aria-hidden />
              <span>Thêm nhân sự / Admin</span>
            </button>
          </div>
        </div>
      </div>

      {topology.error && <LoadState {...topology} />}
      <div className="ds-card">
        <TableHeader title="Danh sách tài khoản">
        <ExpandableSearchForm
          value={search}
          onChange={(val) => {
            setSearch(val);
          }}
          onSubmit={(val) => {
            setSearch(val);
            setDebounced(val.trim());
          }}
          historyScope="admin_users"
          placeholder="Tên, mã hoặc SĐT"
          helperHint="Có thể nhập tên không dấu hoặc 4 số cuối điện thoại."
          ariaLabel="Tìm kiếm nhân sự và tài khoản"
        />
          <FilterPanel
            open={Boolean(draft)}
            activeCount={activeFilterCount}
            onOpen={() =>
              setDraft({
                role: roleFilter,
                active: activeFilter,
                gender: genderFilter,
                branch: branchFilter,
              })
            }
            onCancel={() => setDraft(null)}
            onReset={() =>
              setDraft({
                role: "all",
                active: "all",
                gender: "all",
                branch: "all",
              })
            }
            onApply={() => {
              change({
                role: draft.role === "all" ? "" : draft.role,
                active: draft.active === "all" ? "" : draft.active,
                gender: draft.gender === "all" ? "" : draft.gender,
                branch:
                  draft.role === "patient" || draft.branch === "all"
                    ? ""
                    : draft.branch,
              });
              setDraft(null);
            }}
          >
            <Select
              label="Vai trò"
              value={draft?.role ?? roleFilter}
              onChange={(e) => {
                const nextRole = e.target.value;
                setDraft({
                  ...draft,
                  role: nextRole,
                  branch: nextRole === "patient" ? "all" : draft.branch,
                });
              }}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "doctor", label: "Bác sĩ" },
                { value: "admin", label: "Quản trị" },
                { value: "patient", label: "Bệnh nhân" },
              ]}
            />
            <Select
              label="Trạng thái"
              value={draft?.active ?? activeFilter}
              onChange={(e) => setDraft({ ...draft, active: e.target.value })}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "active", label: "Hoạt động" },
                { value: "inactive", label: "Tạm khóa" },
              ]}
            />
            <Select
              label="Giới tính"
              value={draft?.gender ?? genderFilter}
              onChange={(e) => setDraft({ ...draft, gender: e.target.value })}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "female", label: "Nữ" },
                { value: "male", label: "Nam" },
              ]}
            />
            <Select
              label="Cơ sở công tác"
              searchable
              disabled={(draft?.role ?? roleFilter) === "patient"}
              value={
                (draft?.role ?? roleFilter) === "patient"
                  ? "all"
                  : (draft?.branch ?? branchFilter)
              }
              onChange={(e) => setDraft({ ...draft, branch: e.target.value })}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "unassigned", label: "Chưa phân công" },
                ...branches.map((b) => ({
                  value: String(b.id),
                  label: b.name,
                })),
              ]}
            />
          </FilterPanel>
          {activeFilterCount > 0 && (
            <Button variant="ghost" onClick={clearFilters}>
              Xóa bộ lọc
            </Button>
          )}
        </TableHeader>
        {result.error ? <LoadState {...result} /> : loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : (
          <>
          <div className="overflow-x-auto base-table-container">
            <table className="base-table w-full min-w-[840px]">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Mã định danh</th>
                  <th className="whitespace-nowrap">Họ và tên</th>
                  <th className="whitespace-nowrap">Số điện thoại</th>
                  <th className="whitespace-nowrap">Vai trò</th>
                  <th className="whitespace-nowrap">Trạng thái</th>
                  <th className="text-right w-16 whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {paginatedStaffs.length > 0 ? (
                  paginatedStaffs.map((st) => {
                    return (
                      <tr key={st.id}>
                        <td data-field="Mã định danh" className="base-mono font-semibold text-sm text-[var(--dm-accent)] whitespace-nowrap">
                          {st.employee_code}
                        </td>
                        <td data-field="Họ và tên" className="whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <span aria-hidden="true">
                              <Avatar size="md" name={st.full_name} />
                            </span>
                            <TruncatedText
                              text={st.full_name}
                              maxWidthClass="max-w-[200px]"
                              className="font-semibold text-sm text-[var(--v2-ink)]"
                            />
                          </div>
                        </td>
                        <td data-field="Số điện thoại" className="base-mono text-sm text-[var(--v2-ink)] whitespace-nowrap">
                          {st.phone || "—"}
                        </td>
                        <td data-field="Vai trò" className="text-sm text-[var(--v2-ink)] whitespace-nowrap">{st.roleLabel}</td>
                        <td data-field="Trạng thái">
                            <StatusBadge
                              variant={st.is_active ? "active" : "inactive"}
                              label={st.is_active ? "Hoạt động" : "Tạm khóa"}
                              dot
                            />
                        </td>
                        <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                          <RecordDetailAction code={st.employee_code} to={withSource(`/admin/users/${st.user_id}`)} title={`Thao tác tài khoản ${st.employee_code}`}
                            items={[
                              {
                                label: "Chỉnh sửa tài khoản",
                                icon: "edit-2",
                                onClick: () => openEditModal(st),
                              },
                              ...(st.role_id !== 4
                                ? [
                                    {
                                      label: "Phân công",
                                      icon: "routing",
                                      onClick: () => openAssignModal(st),
                                    },
                                  ]
                                : []),
                              {
                                label: st.is_active ? "Tạm khóa tài khoản" : "Kích hoạt tài khoản",
                                disabled: updatingStatus || Number(currentUser?.user_id) === st.user_id,
                                icon: st.is_active ? "lock" : "unlock",
                                onClick: () => handleToggleActive(st),
                              },
                              ...(st.role_id !== 1
                                ? [
                                    { divider: true },
                                    {
                                      label: "Xóa người dùng",
                                      icon: "trash",
                                      variant: "destructive",
                                      onClick: () => handleDeleteUserRequest(st),
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={6} className="py-8">
                      <EmptyState
                        icon="profile-2user"
                        title={query ? "Không tìm thấy tài khoản phù hợp" : "Chưa có tài khoản trong nhóm này"}
                        description="Thử xóa từ khóa tìm kiếm hoặc chọn phân nhóm vai trò khác."
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalItems={total}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
            }}
            pageSizeOptions={[5, 10, 20]}
          />
          </>
        )}
      </div>

      {/* Modal 1: Thêm Nhân Sự Mới */}
      <Modal
        open={showModal}
        onClose={() => setShowModal(false)}
        title="Thêm tài khoản nhân sự / Quản trị"
        size="lg"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowModal(false)}>
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              form="admin-create-staff-form"
              loading={creatingStaff}
              disabled={creatingStaff}
            >
              Thêm nhân sự
            </Button>
          </>
        }
      >
        <form
          id="admin-create-staff-form"
          onSubmit={handleCreate}
          className="grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-5 items-start"
        >
          <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="um-new-role" className="text-xs font-bold text-gray-700 block mb-1">
                Vai trò <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <Select
                id="um-new-role"
                value={newStaff.role_id}
                onChange={(e) => setNewStaff({ ...newStaff, role_id: Number(e.target.value) })}
                className="text-xs w-full"
              >
                {staffRoleOptions.filter(r => r.role_id === 1 || r.role_id === 2).map((r) => (
                  <option key={r.role_id} value={r.role_id}>
                    {r.role_name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="um-new-gender" className="text-xs font-bold text-gray-700 block mb-1">
                Giới tính <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <Select
                id="um-new-gender"
                value={newStaff.gender}
                onChange={(e) => setNewStaff({ ...newStaff, gender: e.target.value })}
                className="text-xs w-full"
              >
                <option value="female">Nữ</option>
                <option value="male">Nam</option>
              </Select>
            </div>
          </div>

          <div>
            <label htmlFor="um-new-name" className="text-xs font-bold text-gray-700 block mb-1">
              Họ và tên nhân sự <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="um-new-name"
              type="text"
              value={newStaff.name}
              onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })}
              placeholder="VD: BS. Vũ Thị Hằng"
              className="base-input text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="um-new-phone" className="text-xs font-bold text-gray-700 block mb-1">
              Số điện thoại đăng nhập <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="um-new-phone"
              type="tel"
              inputMode="numeric"
              value={newStaff.phone}
              onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })}
              onBlur={() => setStaffPhoneTouched(true)}
              placeholder="0978123456"
              aria-invalid={showStaffPhoneError} aria-describedby={showStaffPhoneError ? "staff-phone-error" : undefined}
              className={`base-input base-mono text-sm ${showStaffPhoneError ? "is-error" : ""}`}
              required
            />
            {showStaffPhoneError && (
              <p id="staff-phone-error" role="alert" className="mt-1 text-xs font-semibold flex items-center gap-1.5 text-[#DC2626]">
                <CircleX size={17} aria-hidden />
                <span>{staffPhoneStatus.message}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="um-new-password" className="text-xs font-bold text-gray-700 block mb-1">
              Mật khẩu khởi tạo <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="um-new-password"
              type="password"
              value={newStaff.password}
              onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
              placeholder="Nhập mật khẩu đạt chuẩn bảo mật..."
              className="base-input base-mono text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="um-new-branch" className="text-xs font-bold text-gray-700 block mb-1">
              Chi nhánh công tác ban đầu <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <Select
              id="um-new-branch"
              searchable
              value={newStaff.branch_id}
              onChange={(e) => {
                const bId = e.target.value;
                const branchDepts = departments.filter((d) => String(d.branch_id) === String(bId));
                const dId = branchDepts[0]?.id ? String(branchDepts[0].id) : "";
                const deptRooms = rooms.filter((r) => String(r.department_id) === dId);
                setNewStaff({
                  ...newStaff,
                  branch_id: bId,
                  department_id: dId,
                  room_id: deptRooms[0]?.id ? String(deptRooms[0].id) : "",
                });
              }}
              className="text-xs w-full"
            >
              {branches.length === 0 ? (
                <option value="">Chưa có dữ liệu chi nhánh</option>
              ) : (
                branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))
              )}
            </Select>
          </div>
          </div>
          <div className="md:sticky md:top-0">
            <PasswordRequirements password={newStaff.password} />
          </div>
        </form>
      </Modal>

      {/* Modal 2: Chỉnh sửa tài khoản người dùng */}
      <Modal
        open={showEditModal && Boolean(editingUser)}
        onClose={() => {
          setShowEditModal(false);
          setEditingUser(null);
        }}
        title="Chỉnh sửa thông tin tài khoản"
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowEditModal(false);
                setEditingUser(null);
              }}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              form="admin-edit-user-form"
              loading={savingEdit}
              disabled={savingEdit}
            >
              Lưu thay đổi
            </Button>
          </>
        }
      >
        {editingUser && (
          <form id="admin-edit-user-form" onSubmit={handleSaveEditUser} className="space-y-4">
            <div>
              <label htmlFor="um-edit-name" className="text-xs font-bold text-gray-700 block mb-1">
                Họ và tên *
              </label>
              <input
                id="um-edit-name"
                type="text"
                value={editForm.full_name}
                onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                className="base-input text-sm"
                required
              />
            </div>

            <div>
              <span className="text-xs font-bold text-gray-700 block mb-1">
                Số điện thoại đăng nhập
              </span>
              <div className="ds-surface-informational px-3.5 py-2.5 space-y-1">
                <div className="base-mono font-semibold text-sm text-slate-900">
                  {editingUser.phone || "Chưa có số điện thoại"}
                </div>
                <p className="text-xs text-slate-600">
                  Không thể đổi số điện thoại tại đây.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="um-edit-gender" className="text-xs font-bold text-gray-700 block mb-1">
                  Giới tính *
                </label>
                <Select
                  id="um-edit-gender"
                  value={editForm.gender}
                  onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                  className="text-xs w-full"
                >
                  <option value="female">Nữ</option>
                  <option value="male">Nam</option>
                </Select>
              </div>

              <div>
                <label htmlFor="um-edit-active" className="text-xs font-bold text-gray-700 block mb-1">
                  Trạng thái tài khoản
                </label>
                <Select
                  id="um-edit-active"
                  value={editForm.is_active ? "1" : "0"}
                  onChange={(e) => setEditForm({ ...editForm, is_active: e.target.value === "1" })}
                  disabled={Number(currentUser?.user_id) === Number(editingUser.user_id)}
                  className="text-xs w-full"
                >
                  <option value="1">Hoạt động</option>
                  <option value="0">Tạm khóa</option>
                </Select>
              </div>
            </div>

            <div>
              <label htmlFor="um-edit-role" className="text-xs font-bold text-gray-700 block mb-1">
                Vai trò
              </label>
              {editingUser.role_id === 4 ? (
                <div className="ds-surface-informational px-3.5 py-2.5 text-xs text-slate-700">
                  <strong>Bệnh nhân</strong>. Vai trò này không thể thay đổi.
                </div>
              ) : (
                <Select
                  id="um-edit-role"
                  value={editForm.role_id}
                  onChange={(e) => setEditForm({ ...editForm, role_id: Number(e.target.value) })}
                  disabled={Number(currentUser?.user_id) === Number(editingUser.user_id)}
                  className="text-xs w-full"
                >
                  {staffRoleOptions.filter(r => r.role_id === 2 || editingUser.role_id === 1).map((r) => (
                    <option key={r.role_id} value={r.role_id}>
                      {r.role_name}
                    </option>
                  ))}
                </Select>
              )}
              {Number(currentUser?.user_id) === Number(editingUser.user_id) && (
                <p className="mt-1.5 text-xs text-slate-600">
                  Bạn không thể đổi vai trò hoặc khóa tài khoản của chính mình.
                </p>
              )}
            </div>
          </form>
        )}
      </Modal>

      {/* Modal 3: Phân Công Công Tác & Phòng Trực */}
      <Modal
        open={showAssignModal && Boolean(selectedStaff)}
        onClose={() => {
          setShowAssignModal(false);
          setSelectedStaff(null);
        }}
        title="Phân công công tác & phòng trực"
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowAssignModal(false);
                setSelectedStaff(null);
              }}
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              form="admin-assign-staff-form"
              loading={assigning} disabled={assigning || !assignment.branch_id || !assignment.department_id}
            >
              Lưu phân công
            </Button>
          </>
        }
      >
        {selectedStaff && (
          <form id="admin-assign-staff-form" onSubmit={handleSaveAssignment} className="space-y-4">
            <div className="p-3 bg-[#EEF3FA] rounded-[12px] flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-[var(--base-brand-navy)] text-white font-bold flex items-center justify-center text-xs shrink-0">
                {String(selectedStaff.employee_code).slice(-2)}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-gray-900 truncate">{selectedStaff.full_name}</div>
                <span className="text-xs text-gray-600 block">{selectedStaff.specialty}</span>
                <div className="text-xs base-mono text-slate-500 mt-0.5 truncate">
                  Đơn vị hiện tại: {selectedStaff.room}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="um-assign-branch" className="text-xs font-bold text-gray-700 block mb-1">
                1. Chi nhánh trực thuộc *
              </label>
              <Select
                id="um-assign-branch"
                searchable
                value={assignment.branch_id}
                onChange={(e) => handleBranchSelectInAssign(e.target.value)}
                className="text-xs w-full"
                required
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    CS-{b.id} — {b.name} ({b.address})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label htmlFor="um-assign-dept" className="text-xs font-bold text-gray-700 block mb-1">
                2. Khoa / Trung tâm chuyên môn *
              </label>
              <Select
                id="um-assign-dept"
                searchable
                value={assignment.department_id}
                onChange={(e) => handleDeptSelectInAssign(e.target.value)}
                className="text-xs w-full"
                required
              >
                {availableDeptsForAssign.length === 0 ? (
                  <option value="">Chi nhánh này chưa có khoa nào</option>
                ) : (
                  availableDeptsForAssign.map((d) => (
                    <option key={d.id} value={d.id}>
                      KH-{d.id} — {d.name}
                    </option>
                  ))
                )}
              </Select>
            </div>

            <div>
              <label htmlFor="um-assign-room" className="text-xs font-bold text-gray-700 block mb-1">
                3. Phòng khám / Phòng thủ thuật
              </label>
              <Select
                id="um-assign-room"
                searchable
                value={assignment.room_id}
                onChange={(e) => setAssignment({ ...assignment, room_id: e.target.value })}
                className="text-xs w-full"
              >
                <option value="">-- Không cố định phòng --</option>
                {availableRoomsForAssign.map((r) => (
                  <option key={r.id} value={r.id}>
                    PK-{r.id} — {r.name}{r.department_id == null ? " (Chưa phân khoa)" : ""}
                  </option>
                ))}
              </Select>
            </div>
          </form>
        )}
      </Modal>

      {/* Confirm Delete User */}
      <ConfirmDialog
        open={Boolean(confirmDeleteTarget)}
        onClose={() => setConfirmDeleteTarget(null)}
        onConfirm={confirmDeleteUser}
        title="Xác nhận xóa người dùng"
        message={
          confirmDeleteTarget
            ? `Bạn có chắc chắn muốn xóa tài khoản "${confirmDeleteTarget.full_name}"? Hồ sơ bệnh án liên quan vẫn được bảo toàn theo quy định.`
            : ""
        }
        confirmLabel="Xác nhận xóa"
        cancelLabel="Hủy bỏ"
        variant="destructive"
        loading={deletingUser}
      />

      {/* Confirm Toggle Active User */}
      <ConfirmDialog
        open={Boolean(confirmToggleTarget)}
        onClose={() => !updatingStatus && setConfirmToggleTarget(null)}
        onConfirm={confirmToggleActive}
        title={confirmToggleTarget?.is_active ? "Xác nhận tạm khóa tài khoản" : "Xác nhận kích hoạt tài khoản"}
        message={
          confirmToggleTarget
            ? `${confirmToggleTarget.is_active ? "Tạm khóa" : "Kích hoạt lại"} tài khoản ${confirmToggleTarget.employee_code} của ${confirmToggleTarget.full_name}?`
            : ""
        }
        confirmLabel={confirmToggleTarget?.is_active ? "Tạm khóa" : "Kích hoạt lại"}
        cancelLabel="Hủy"
        variant={confirmToggleTarget?.is_active ? "destructive" : "primary"}
        loading={updatingStatus}
      />
    </div>
  );
}
