import { Plus, Building2, HeartPulse, ChevronRight } from "lucide-react";
import "./AdminDirectory.css";
import { UnitStatus } from "./AdminStatus";
import { useFormSubmit } from "../../hooks/useFormSubmit";
import RecordDetailAction from "../../components/common/RecordDetailAction";
import { useList } from "../../hooks/useList";
import { withSource } from "../../utils/navigation";
import LoadState from "../../components/common/LoadState";
import { useState, useEffect, useCallback, useMemo } from "react";
import toast from "react-hot-toast";
import { adminService } from "../../services";
import Pagination from "../../components/ui/Pagination";
import {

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
} from "../../components/ui";
import { filterAndRankEndToEnd, matchEndToEndSearch } from "../../utils/searchUtils";

const DEPT_TYPES = [
  "Lâm sàng",
  "Cận lâm sàng",
  "Tiếp đón & Hành chính",
  "Hồi sức - Cấp cứu",
];

export default function TopologyManagement() {

  const { saving, submit } = useFormSubmit();
  // Tab chế độ xem: 'all' (Tất cả cây phân cấp), 'branches' (Cơ sở), 'departments' (Khoa), 'rooms' (Phòng khám)
  const { params, page:currentPage, limit:pageSize, setPage:setCurrentPage, change } = useList();
  const activeTab = params.get("tab") || "all";
  const branchFilter = params.get("branch") || "all";
  const deptFilter = params.get("department") || "all";
  const deptTypeFilter = params.get("deptType") || "all";
  const statusFilter = ["active", "inactive"].includes(params.get("status"))
    ? params.get("status")
    : "all";
  const [draft, setDraft] = useState(null);
  const activeFilterCount =
    Number(activeTab !== "all") +
    Number(branchFilter !== "all") +
    Number(deptFilter !== "all") +
    Number(deptTypeFilter !== "all") +
    Number(statusFilter !== "all");
  const clearFilters = () =>
    change({ tab: "", branch: "", department: "", deptType: "", status: "" });
  const matchesStatus = (u) =>
    statusFilter === "all" ||
    (statusFilter === "active"
      ? Number(u.is_active) === 1
      : u.is_active != null && Number(u.is_active) !== 1);
  const [error,setError] = useState(null);

  const [branches, setBranches] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);

  // Trạng thái đóng/mở nhánh cây phân cấp (Cơ sở & Khoa)
  // Preserve collapsed parents when following a detail link and returning.
  const collapsedParam = params.get("closed") || "";
  const collapsed = useMemo(() => new Set(collapsedParam.split(",").filter(Boolean)), [collapsedParam]);
  const updateParents = (keys, close = false) => {
    const next = new Set(collapsed);
    for (const key of keys) close ? next.add(key) : next.delete(key);
    change({ closed: [...next].join(","), page: currentPage }, true);
  };
  const toggleParent = key => updateParents([key], !collapsed.has(key));

  // Tìm kiếm nhanh trong cây phân cấp
  const searchQuery = params.get("q") || "";
  const setSearchQuery = q => change({q},true);

  // Modal tạo mới đơn vị
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createType, setCreateType] = useState("branch"); // 'branch' | 'department' | 'room'
  const [createItem, setCreateItem] = useState({
    name: "",
    detail: "",
    phone: "",
    departmentType: "Lâm sàng",
    branchId: "",
    departmentId: "",
    lockedParent: false,
    parentName: "",
  });

  // Modal chỉnh sửa đơn vị
  const [showEditModal, setShowEditModal] = useState(false);
  const [editType, setEditType] = useState("branch");
  const [editItem, setEditItem] = useState({
    id: null,
    name: "",
    detail: "",
    phone: "",
    departmentType: "Lâm sàng",
    branchId: "",
    departmentId: "",
  });

  // Confirm xóa
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState(null);
  const [deletingUnit, setDeletingUnit] = useState(false);

  // Tải dữ liệu toàn bộ cấu trúc hạ tầng y tế
  const loadTopology = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [brList, dpList, rmList] = await Promise.all([
        adminService.listBranches(),
        adminService.listDepartments(),
        adminService.listRooms(),
      ]);
      setBranches(brList);
      setDepartments(dpList);
      setRooms(rmList);

    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTopology();
  }, [loadTopology]);

  // Mở modal thêm Cơ Sở mới (Cấp 1)
  const openAddBranchModal = () => {
    setCreateType("branch");
    setCreateItem({
      name: "",
      detail: "",
      phone: "",
      departmentType: "Lâm sàng",
      branchId: "",
      departmentId: "",
      lockedParent: false,
      parentName: "",
    });
    setShowCreateModal(true);
  };

  // Mở modal thêm Khoa mới (Cấp 2)
  const openAddDeptModal = (targetBranch = null) => {
    const parentB = targetBranch || branches[0];
    setCreateType("department");
    setCreateItem({
      name: "",
      detail: "",
      phone: "",
      departmentType: "Lâm sàng",
      branchId: parentB ? String(parentB.id) : "",
      departmentId: "",
      lockedParent: Boolean(targetBranch),
      parentName: parentB ? parentB.name : "",
    });
    setShowCreateModal(true);
  };

  // Mở modal thêm Phòng khám mới (Cấp 3)
  const openAddRoomModal = (targetDept = null) => {
    const parentD = targetDept || departments[0];
    setCreateType("room");
    setCreateItem({
      name: "",
      detail: "",
      phone: "",
      departmentType: "Lâm sàng",
      branchId: "",
      departmentId: parentD ? String(parentD.id) : "",
      lockedParent: Boolean(targetDept),
      parentName: parentD ? parentD.name : "",
    });
    setShowCreateModal(true);
  };

  // Mở modal chỉnh sửa
  const openEditModal = (type, item) => {
    setEditType(type);
    if (type === "branch") {
      setEditItem({
        id: item.id,
        name: item.name || "",
        detail: item.address || "",
        phone: item.phone || "",
        departmentType: "Lâm sàng",
        branchId: "",
        departmentId: "",
      });
    } else if (type === "department") {
      setEditItem({
        id: item.id,
        name: item.name || "",
        detail: item.description || "",
        phone: "",
        departmentType: item.type || "Lâm sàng",
        branchId: String(item.branch_id || ""),
        departmentId: "",
      });
    } else {
      setEditItem({
        id: item.id,
        name: item.name || "",
        detail: "",
        phone: "",
        departmentType: "Lâm sàng",
        branchId: String(item.branch_id || ""),
        departmentId: item.department_id ? String(item.department_id) : "",
      });
    }
    setShowEditModal(true);
  };

  // Xử lý tạo mới đơn vị
  const handleCreate = async (e) => {
    e.preventDefault();
    if (!createItem.name.trim()) {
      toast.error("Vui lòng nhập tên đơn vị!");
      return;
    }

    try {
      if (createType === "branch") {
        const created = await adminService.createBranch({
          name: createItem.name.trim(),
          address: createItem.detail.trim(),
          phone: createItem.phone.replace(/\s+/g, "").trim(),
        });
        const newBranchId = created?.id;
        toast.success(`Đã thêm cơ sở bệnh viện mới: ${createItem.name.trim()}`);
        setShowCreateModal(false);
        await loadTopology();
        if (newBranchId) updateParents([`b${newBranchId}`]);
      } else if (createType === "department") {
        const bId = Number(createItem.branchId || branches[0]?.id || 1);
        const created = await adminService.createDepartment({
          name: createItem.name.trim(),
          type: createItem.departmentType || "Lâm sàng",
          description: createItem.detail.trim() || "Chuyên khoa lâm sàng",
          branch_id: bId,
        });
        const newDeptId = created?.id;
        toast.success("Đã thêm khoa mới vào cơ sở!");
        setShowCreateModal(false);
        await loadTopology();
        updateParents([`b${bId}`, `d${newDeptId}`]);
      } else {
        const dId = Number(createItem.departmentId || departments[0]?.id || 1);
        await adminService.createRoom({
          name: createItem.name.trim(),
          department_id: dId,
        });
        toast.success("Đã thêm phòng khám mới vào khoa!");
        setShowCreateModal(false);
        await loadTopology();
        updateParents([`d${dId}`]);
      }
    } catch {
      // Handled by apiClient
    }
  };

  // Xử lý cập nhật thông tin đơn vị
  const handleEdit = async (e) => {
    e.preventDefault();
    if (!editItem.name.trim()) {
      toast.error("Vui lòng nhập tên đơn vị!");
      return;
    }

    try {
      if (editType === "branch") {
        await adminService.updateBranch(editItem.id, {
          name: editItem.name.trim(),
          address: editItem.detail.trim(),
          phone: editItem.phone.replace(/\s+/g, "").trim(),
        });
        toast.success(`Đã cập nhật cơ sở "${editItem.name.trim()}"`);
      } else if (editType === "department") {
        await adminService.updateDepartment(editItem.id, {
          name: editItem.name.trim(),
          type: editItem.departmentType || "Lâm sàng",
          description: editItem.detail.trim() || "Chuyên khoa lâm sàng",
          branch_id: Number(editItem.branchId || 1),
        });
        toast.success(`Đã cập nhật khoa "${editItem.name.trim()}"`);
      } else {
        const payload = {
          name: editItem.name.trim(),
        };
        if (editItem.departmentId) {
          payload.department_id = Number(editItem.departmentId);
        }
        await adminService.updateRoom(editItem.id, payload);
        toast.success(`Đã cập nhật phòng "${editItem.name.trim()}"`);
      }
      setShowEditModal(false);
      await loadTopology();
    } catch {
      // Handled by apiClient
    }
  };

  // Yêu cầu xóa đơn vị (ConfirmDialog)
  const requestDelete = (type, item) => {
    const typeLabel =
      type === "branches" ? "cơ sở" : type === "departments" ? "khoa" : "phòng khám";
    setConfirmDeleteTarget({ type, item, typeLabel });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteTarget) return;
    const { type, item } = confirmDeleteTarget;
    setDeletingUnit(true);
    try {
      if (type === "branches") await adminService.deleteBranch(item.id);
      else if (type === "departments") await adminService.deleteDepartment(item.id);
      else await adminService.deleteRoom(item.id);
      toast.success(`Đã xóa ${item.name}`);
      setConfirmDeleteTarget(null);
      await loadTopology();
    } catch {
      // Handled by apiClient
    } finally {
      setDeletingUnit(false);
    }
  };

  // Tra cứu tên cơ sở và khoa
  const getBranchName = (bId) =>
    branches.find((b) => Number(b.id) === Number(bId))?.name || `Cơ sở #${bId}`;
  const getDeptName = (dId, bId = null) =>
    dId
      ? departments.find((d) => Number(d.id) === Number(dId))?.name || `Khoa #${dId}`
      : bId
      ? `Chưa phân khoa (${getBranchName(bId)})`
      : "Chưa phân khoa";

  // Tạo danh sách phẳng phân cấp hiển thị dạng cây liền mạch trong Bảng
  const treeRows = useMemo(() => {
    const query = searchQuery.trim();
    const hasFilter =
      branchFilter !== "all" ||
      deptFilter !== "all" ||
      deptTypeFilter !== "all" ||
      statusFilter !== "all";
    const rows = [];

    const roomMatchesFilters = (r) =>
      (branchFilter === "all" || String(r.branch_id) === branchFilter) &&
      (deptFilter === "all" ||
        (deptFilter === "unassigned"
          ? r.department_id == null
          : String(r.department_id) === deptFilter)) &&
      matchesStatus(r);

    const roomMatchesQuery = (r) =>
      roomMatchesFilters(r) &&
      (!query ||
        matchEndToEndSearch(
          [r.name, `pk-${r.id}`, `pk-${String(r.id).padStart(3, "0")}`, getBranchName(r.branch_id)],
          query
        ).matched);

    const deptMatchesFilters = (d) =>
      (branchFilter === "all" || String(d.branch_id) === branchFilter) &&
      (deptFilter === "all" ||
        (deptFilter !== "unassigned" && String(d.id) === deptFilter)) &&
      (deptTypeFilter === "all" || (d.type || "Lâm sàng") === deptTypeFilter) &&
      matchesStatus(d);

    branches.forEach((branch, bIdx) => {
      if (branchFilter !== "all" && String(branch.id) !== branchFilter) return;
      const isBranchLast = bIdx === branches.length - 1;
      const branchDepts = departments.filter((d) => Number(d.branch_id) === Number(branch.id));
      const unassignedRooms = rooms.filter(
        (r) => r.department_id == null && Number(r.branch_id) === Number(branch.id)
      );
      const isBranchExpanded = !collapsed.has(`b${branch.id}`);

      const matchBranch =
        matchesStatus(branch) &&
        deptFilter === "all" &&
        deptTypeFilter === "all" &&
        (!query ||
          matchEndToEndSearch(
            [
              branch.name,
              branch.address,
              branch.phone,
              `cs-${branch.id}`,
              `cs-${String(branch.id).padStart(3, "0")}`,
            ],
            query
          ).matched);

      const matchingDepts = branchDepts.filter((dept) => {
        const deptRooms = rooms.filter((r) => Number(r.department_id) === Number(dept.id));
        const matchDept =
          deptMatchesFilters(dept) &&
          (!query ||
            matchEndToEndSearch(
              [
                dept.name,
                dept.type,
                dept.description,
                `kh-${dept.id}`,
                `kh-${String(dept.id).padStart(3, "0")}`,
              ],
              query
            ).matched);
        const matchRoom =
          deptTypeFilter === "all" && deptRooms.some(roomMatchesQuery);
        return matchDept || matchRoom;
      });

      const matchingUnassignedRooms =
        deptTypeFilter === "all"
          ? unassignedRooms.filter(roomMatchesQuery)
          : [];
      const totalChildren = branchDepts.length + unassignedRooms.length;

      if (
        (!query && !hasFilter) ||
        matchBranch ||
        matchingDepts.length > 0 ||
        matchingUnassignedRooms.length > 0
      ) {
        // Hàng Cấp 1: Cơ sở (Branch)
        rows.push({
          id: `branch-${branch.id}`,
          type: "branch",
          item: branch,
          level: 0,
          code: `CS-${String(branch.id).padStart(3, "0")}`,
          name: branch.name,
          address: branch.address || "—",
          phone: branch.phone || "—",

          isExpanded: isBranchExpanded,
          hasChildren: totalChildren > 0,
          childCount: totalChildren,
          isLastInParent: isBranchLast,
        });

        // Nếu mở rộng cơ sở hoặc đang tìm kiếm/lọc
        if (isBranchExpanded || query || hasFilter) {
          const deptsToRender = query || hasFilter ? matchingDepts : branchDepts;
          const unassignedToRender =
            query || hasFilter
              ? matchingUnassignedRooms
              : deptTypeFilter === "all"
                ? unassignedRooms
                : [];

          deptsToRender.forEach((dept, dIdx) => {
            const isDeptLast = dIdx === deptsToRender.length - 1 && unassignedToRender.length === 0;
            const deptRooms = rooms.filter((r) => Number(r.department_id) === Number(dept.id));
            const isDeptExpanded = !collapsed.has(`d${dept.id}`);
            const matchingRooms = deptRooms.filter(roomMatchesQuery);

            // Hàng Cấp 2: Khoa (Department)
            rows.push({
              id: `dept-${dept.id}`,
              type: "department",
              item: dept,
              branch: branch,
              level: 1,
              code: `KH-${String(dept.id).padStart(3, "0")}`,
              name: dept.name,
              address: dept.description || dept.type || "Lâm sàng",

              isExpanded: isDeptExpanded,
              isLastInParent: isDeptLast,
              hasChildren: deptRooms.length > 0,
              childCount: deptRooms.length,
            });

            if (isDeptExpanded || query || hasFilter) {
              const roomsToRender = query || hasFilter ? matchingRooms : deptRooms;
              roomsToRender.forEach((room, rIdx) => {
                const isRoomLast = rIdx === roomsToRender.length - 1;
                rows.push({
                  id: `room-${room.id}`,
                  type: "room",
                  item: room,
                  dept: dept,
                  branch: branch,
                  level: 2,
                  code: `PK-${String(room.id).padStart(3, "0")}`,
                  name: room.name,
                  address: dept.name,

                  isParentLast: isDeptLast,
                  isLastInParent: isRoomLast,
                });
              });
            }
          });

          // Phòng trực thuộc cơ sở nhưng chưa gắn khoa (department_id == null)
          unassignedToRender.forEach((room, rIdx) => {
            const isRoomLast = rIdx === unassignedToRender.length - 1;
            rows.push({
              id: `room-${room.id}`,
              type: "room",
              isBranchChildRoom: true,
              item: room,
              branch: branch,
              level: 1,
              code: `PK-${String(room.id).padStart(3, "0")}`,
              name: room.name,
              address: "Chưa phân khoa",

              isLastInParent: isRoomLast,
            });
          });
        }
      }
    });

    return rows;
  }, [
    branches,
    departments,
    rooms,
    collapsed,
    searchQuery,
    branchFilter,
    deptFilter,
    deptTypeFilter,
    statusFilter,
  ]);

  // Danh sách phẳng cho từng tab riêng lẻ (tìm đối soát đầu–cuối)
  const flatBranches = useMemo(
    () =>
      filterAndRankEndToEnd(
        branches.filter(
          (b) =>
            (branchFilter === "all" || String(b.id) === branchFilter) &&
            matchesStatus(b),
        ),
        searchQuery,
        (b) => [
          b.name,
          b.address,
          b.phone,
          `CS-${b.id}`,
          `CS-${String(b.id).padStart(3, "0")}`,
        ],
      ),
    [branches, searchQuery, branchFilter, statusFilter]
  );

  const flatDepartments = useMemo(
    () =>
      filterAndRankEndToEnd(
        departments.filter(
          (d) =>
            (branchFilter === "all" || String(d.branch_id) === branchFilter) &&
            (deptFilter === "all" ||
              (deptFilter !== "unassigned" && String(d.id) === deptFilter)) &&
            (deptTypeFilter === "all" ||
              (d.type || "Lâm sàng") === deptTypeFilter) &&
            matchesStatus(d),
        ),
        searchQuery,
        (d) => [
          d.name,
          d.type,
          d.description,
          getBranchName(d.branch_id),
          `KH-${d.id}`,
          `KH-${String(d.id).padStart(3, "0")}`,
        ],
      ),
    [departments, branches, searchQuery, branchFilter, deptFilter, deptTypeFilter, statusFilter]
  );

  const flatRooms = useMemo(
    () =>
      filterAndRankEndToEnd(
        rooms.filter(
          (r) =>
            (branchFilter === "all" || String(r.branch_id) === branchFilter) &&
            (deptFilter === "all" ||
              (deptFilter === "unassigned"
                ? r.department_id == null
                : String(r.department_id) === deptFilter)) &&
            matchesStatus(r),
        ),
        searchQuery,
        (r) => [
          r.name,
          getDeptName(r.department_id, r.branch_id),
          getBranchName(r.branch_id),
          `PK-${r.id}`,
          `PK-${String(r.id).padStart(3, "0")}`,
        ],
      ),
    [rooms, departments, branches, searchQuery, branchFilter, deptFilter, statusFilter]
  );

  const paginatedBranches = flatBranches.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const paginatedDepts = flatDepartments.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const paginatedRooms = flatRooms.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="admin-directory base-page-stack">
      {/* 1. Hero Banner (Chuẩn Design System đồng bộ Admin & Doctor) */}
      <div className="base-hero">
        <div className="base-hero-content">
          <div>
            <h1 className="base-hero-title">Cơ sở y tế</h1>
          </div>
          <div className="base-hero-actions">
            <button
              type="button"
              onClick={openAddBranchModal}
              className="base-btn-hero-accent cursor-pointer"
            >
              <Plus size={17} aria-hidden />
              <span>Thêm cơ sở</span>
            </button>
          </div>
        </div>
      </div>

      <div className="ds-card">
        <TableHeader
          title="Danh sách đơn vị"
          count={
            activeTab === "all"
              ? treeRows.length
              : activeTab === "branches"
                ? filteredBranches.length
                : activeTab === "departments"
                  ? filteredDepts.length
                  : filteredRooms.length
          }
        >
        <ExpandableSearchForm
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val);

          }}
          onSubmit={(val) => {
            setSearchQuery(val);

          }}
          historyScope="admin_topology"
          placeholder="Tên hoặc mã đơn vị"
          helperHint="Có thể nhập tên không dấu."
          ariaLabel="Tìm đơn vị y tế"
        />
          <FilterPanel
            open={Boolean(draft)}
            activeCount={activeFilterCount}
            onOpen={() =>
              setDraft({
                tab: activeTab,
                branch: branchFilter,
                department: deptFilter,
                deptType: deptTypeFilter,
                status: statusFilter,
              })
            }
            onCancel={() => setDraft(null)}
            onReset={() =>
              setDraft({
                tab: "all",
                branch: "all",
                department: "all",
                deptType: "all",
                status: "all",
              })
            }
            onApply={() => {
              change({
                tab: draft.tab === "all" ? "" : draft.tab,
                branch: draft.branch === "all" ? "" : draft.branch,
                department:
                  draft.department === "all" ? "" : draft.department,
                deptType: draft.deptType === "all" ? "" : draft.deptType,
                status: draft.status === "all" ? "" : draft.status,
              });
              setDraft(null);
            }}
          >
            <Select
              label="Loại đơn vị"
              value={draft?.tab ?? activeTab}
              onChange={(e) => setDraft({ ...draft, tab: e.target.value })}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "branches", label: "Cơ sở" },
                { value: "departments", label: "Khoa" },
                { value: "rooms", label: "Phòng khám" },
              ]}
            />
            <Select
              label="Cơ sở trực thuộc"
              searchable
              value={draft?.branch ?? branchFilter}
              onChange={(e) => {
                const nextBranch = e.target.value;
                const keepDept =
                  draft.department === "all" ||
                  draft.department === "unassigned" ||
                  departments.some(
                    (d) =>
                      String(d.id) === draft.department &&
                      (nextBranch === "all" ||
                        String(d.branch_id) === nextBranch),
                  );
                setDraft({
                  ...draft,
                  branch: nextBranch,
                  department: keepDept ? draft.department : "all",
                });
              }}
              options={[
                { value: "all", label: "Tất cả" },
                ...branches.map((b) => ({
                  value: String(b.id),
                  label: b.name,
                })),
              ]}
            />
            <Select
              label="Khoa phụ trách"
              searchable
              value={draft?.department ?? deptFilter}
              onChange={(e) =>
                setDraft({ ...draft, department: e.target.value })
              }
              options={[
                { value: "all", label: "Tất cả" },
                { value: "unassigned", label: "Chưa phân khoa" },
                ...departments
                  .filter(
                    (d) =>
                      (draft?.branch ?? branchFilter) === "all" ||
                      String(d.branch_id) === (draft?.branch ?? branchFilter),
                  )
                  .map((d) => ({ value: String(d.id), label: d.name })),
              ]}
            />
            <Select
              label="Phân loại khoa"
              value={draft?.deptType ?? deptTypeFilter}
              onChange={(e) =>
                setDraft({ ...draft, deptType: e.target.value })
              }
              options={[
                { value: "all", label: "Tất cả" },
                ...DEPT_TYPES.map((t) => ({ value: t, label: t })),
              ]}
            />
            <Select
              label="Trạng thái"
              value={draft?.status ?? statusFilter}
              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "active", label: "Hoạt động" },
                { value: "inactive", label: "Tạm dừng" },
              ]}
            />
          </FilterPanel>
          {activeFilterCount > 0 && (
            <Button variant="ghost" onClick={clearFilters}>
              Xóa bộ lọc
            </Button>
          )}
        </TableHeader>

      {/* 3. Bảng Dữ Liệu */}
      {error ? <LoadState error={error} retry={loadTopology} /> : loading ? (
        <TableSkeleton rows={6} cols={5} />
      ) : activeTab === "all" ? (
        /* ================= BẢNG CÂY PHÂN CẤP TỔNG HỢP ================= */
        <div>
          <div className="overflow-x-auto base-table-container">
            <table className="base-table w-full">
              <thead>
                <tr>
                  <th className="w-[42%] whitespace-nowrap">Tên đơn vị</th>
                  <th className="whitespace-nowrap">Mã định danh</th>
                  <th className="whitespace-nowrap">Địa chỉ / Chức năng</th>
                  <th className="whitespace-nowrap">Trạng thái</th>
                  <th className="text-right w-16 whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {treeRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8">
                      <EmptyState
                        icon="buildings"
                        title="Không tìm thấy đơn vị phù hợp"
                        description="Chưa có cơ sở, khoa hay phòng khám khớp với từ khóa tìm kiếm."
                      />
                    </td>
                  </tr>
                ) : (
                  treeRows.map((row) => {
                    if (row.type === "branch") {
                      return (
                        <tr key={row.id} className="hover:bg-blue-50/25 transition-colors group">
                          <td className="whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => toggleParent(`b${row.item.id}`)}
                                className="w-6 h-6 flex items-center justify-center text-gray-500 hover:text-gray-900 cursor-pointer shrink-0 transition-colors"
                                aria-expanded={Boolean(row.isExpanded || searchQuery.trim())}
                                aria-label={`${row.isExpanded ? "Thu gọn" : "Mở rộng"} ${row.item.name}`}
                                disabled={Boolean(searchQuery.trim()) || !row.hasChildren}
                                title={row.isExpanded ? "Thu gọn danh sách" : "Mở rộng danh sách"}
                              >
                                <ChevronRight
                                  size={16}
                                  aria-hidden
                                  className={
                                    row.isExpanded || searchQuery.trim()
                                      ? "rotate-90 transition-transform"
                                      : "transition-transform"
                                  }
                                />
                              </button>

                              <div className="w-7 h-7 rounded-lg bg-[var(--v2-soft)] text-[var(--v2-accent)] flex items-center justify-center shrink-0">
                                <Building2 size={17} aria-hidden />
                              </div>


                              <TruncatedText
                                text={row.name}
                                maxWidthClass="max-w-[260px]"
                                className="text-sm font-semibold text-[var(--v2-ink)]"
                              />
                            </div>
                          </td>

                          <td className="base-mono text-sm font-semibold text-[var(--dm-accent)] whitespace-nowrap">
                            {row.code}
                          </td>

                          <td className="text-sm text-[var(--v2-muted)] whitespace-nowrap">
                            <TruncatedText text={row.address} maxWidthClass="max-w-[240px]" />
                          </td>

                          <td className="whitespace-nowrap">
                            <UnitStatus unit={row.item} />
                          </td>

                          <td className="text-right whitespace-nowrap sticky-action-col">
                            <RecordDetailAction code={row.code} to={withSource(`/admin/topology/branches/${row.item.id}`)}
                              items={[
                                {
                                  label: "Thêm khoa trực thuộc",
                                  icon: "add",
                                  onClick: () => openAddDeptModal(row.item),
                                },
                                {
                                  label: "Chỉnh sửa cơ sở",
                                  icon: "edit-2",
                                  onClick: () => openEditModal("branch", row.item),
                                },
                                { divider: true },
                                {
                                  label: "Xóa cơ sở này",
                                  icon: "trash",
                                  variant: "destructive",
                                  onClick: () => requestDelete("branches", row.item),
                                },
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    }

                    if (row.type === "department") {
                      return (
                        <tr key={row.id} className="hover:bg-indigo-50/20 transition-colors group">
                          <td className="whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <div className="flex items-center shrink-0 w-8 h-10 relative mr-1 self-stretch">
                                <div
                                  className="absolute left-3 top-0 w-px bg-gray-300"
                                  style={{ height: row.isLastInParent ? "50%" : "100%" }}
                                />
                                <div className="absolute left-3 top-1/2 w-4 h-px bg-gray-300" />
                              </div>

                              <button
                                type="button"
                                onClick={() => toggleParent(`d${row.item.id}`)}
                                className="w-5 h-5 flex items-center justify-center text-gray-500 hover:text-gray-900 cursor-pointer shrink-0 transition-colors"
                                aria-expanded={Boolean(row.isExpanded || searchQuery.trim())}
                                aria-label={`${row.isExpanded ? "Thu gọn" : "Mở rộng"} ${row.item.name}`}
                                disabled={Boolean(searchQuery.trim()) || !row.hasChildren}
                                title={row.isExpanded ? "Thu gọn phòng khám" : "Xem phòng khám của khoa"}
                              >
                                <ChevronRight
                                  size={16}
                                  aria-hidden
                                  className={
                                    row.isExpanded || searchQuery.trim()
                                      ? "rotate-90 transition-transform"
                                      : "transition-transform"
                                  }
                                />
                              </button>

                              <div className="w-6 h-6 rounded-lg bg-[var(--v2-soft)] text-[var(--v2-accent)] flex items-center justify-center shrink-0">
                                <HeartPulse size={17} aria-hidden />
                              </div>


                              <TruncatedText
                                text={row.name}
                                maxWidthClass="max-w-[230px]"
                                className="text-sm font-semibold text-[var(--v2-ink)]"
                              />
                            </div>
                          </td>

                          <td className="base-mono text-sm font-semibold text-[var(--dm-accent)] whitespace-nowrap">
                            {row.code}
                          </td>

                          <td className="text-sm text-[var(--v2-muted)] whitespace-nowrap">
                            <TruncatedText text={row.address} maxWidthClass="max-w-[240px]" />
                          </td>

                          <td className="whitespace-nowrap">
                            <UnitStatus unit={row.item} />
                          </td>

                          <td className="text-right whitespace-nowrap sticky-action-col">
                            <RecordDetailAction code={row.code} to={withSource(`/admin/topology/departments/${row.item.id}`)}
                              items={[
                                {
                                  label: "Thêm phòng khám",
                                  icon: "add",
                                  onClick: () => openAddRoomModal(row.item),
                                },
                                {
                                  label: "Chỉnh sửa khoa",
                                  icon: "edit-2",
                                  onClick: () => openEditModal("department", row.item),
                                },
                                { divider: true },
                                {
                                  label: "Xóa khoa này",
                                  icon: "trash",
                                  variant: "destructive",
                                  onClick: () => requestDelete("departments", row.item),
                                },
                              ]}
                            />
                          </td>
                        </tr>
                      );
                    }

                    // --- CẤP 3 (HOẶC PHÒNG CHƯA PHÂN KHOA TRỰC THUỘC CƠ SỞ): PHÒNG KHÁM ---
                    return (
                      <tr key={row.id} className="hover:bg-emerald-50/20 transition-colors group">
                        <td className="whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {row.isBranchChildRoom ? (
                              <div className="flex items-center shrink-0 w-8 h-10 relative mr-1 self-stretch">
                                <div
                                  className="absolute left-3 top-0 w-px bg-gray-300"
                                  style={{ height: row.isLastInParent ? "50%" : "100%" }}
                                />
                                <div className="absolute left-3 top-1/2 w-4 h-px bg-gray-300" />
                              </div>
                            ) : (
                              <div className="flex items-center shrink-0 w-16 h-10 relative mr-1 self-stretch">
                                {!row.isParentLast && (
                                  <div className="absolute left-3 top-0 bottom-0 w-px bg-gray-300" />
                                )}
                                <div
                                  className="absolute left-10 top-0 w-px bg-gray-300"
                                  style={{ height: row.isLastInParent ? "50%" : "100%" }}
                                />
                                <div className="absolute left-10 top-1/2 w-4 h-px bg-gray-300" />
                              </div>
                            )}


                            <TruncatedText
                              text={row.name}
                              maxWidthClass="max-w-[230px]"
                              className="text-sm font-medium text-[var(--v2-ink)]"
                            />
                          </div>
                        </td>

                        <td className="base-mono text-sm font-semibold text-[var(--dm-accent)] whitespace-nowrap">
                          {row.code}
                        </td>

                        <td className="text-sm text-[var(--v2-muted)] whitespace-nowrap">
                          <TruncatedText text={row.address} maxWidthClass="max-w-[240px]" />
                        </td>

                        <td className="whitespace-nowrap">
                          <UnitStatus unit={row.item} />
                        </td>

                        <td className="text-right whitespace-nowrap sticky-action-col">
                          <RecordDetailAction code={row.code} to={withSource(`/admin/topology/rooms/${row.item.id}`)}
                            items={[
                              {
                                label: "Chỉnh sửa phòng",
                                icon: "edit-2",
                                onClick: () => openEditModal("room", row.item),
                              },
                              { divider: true },
                              {
                                label: "Xóa phòng này",
                                icon: "trash",
                                variant: "destructive",
                                onClick: () => requestDelete("rooms", row.item),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === "branches" ? (
        /* ================= TAB BẢNG CƠ SỞ (FLAT) ================= */
        <div>
          <div className="overflow-x-auto base-table-container">
            <table className="base-table w-full">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Mã cơ sở</th>
                  <th className="whitespace-nowrap">Tên cơ sở bệnh viện</th>
                  <th className="whitespace-nowrap">Địa chỉ trụ sở</th>
                  <th className="whitespace-nowrap">Hotline liên hệ</th>
                  <th className="whitespace-nowrap">Trạng thái</th>
                  <th className="text-right w-16 whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {paginatedBranches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8">
                      <EmptyState
                        icon="hospital"
                        title="Không có cơ sở phù hợp"
                        description="Thử xóa từ khóa tìm kiếm để xem toàn bộ danh sách cơ sở."
                      />
                    </td>
                  </tr>
                ) : (
                  paginatedBranches.map((b) => {
                    return (
                      <tr key={b.id}>
                        <td data-field="Mã cơ sở" className="base-mono font-semibold text-sm text-[var(--dm-accent)] whitespace-nowrap">
                          CS-{String(b.id).padStart(3, "0")}
                        </td>
                        <td data-field="Tên cơ sở bệnh viện" className="font-semibold text-sm text-[var(--v2-ink)] whitespace-nowrap">
                          <TruncatedText text={b.name} maxWidthClass="max-w-[260px]" />
                        </td>
                        <td data-field="Địa chỉ trụ sở" className="text-sm text-[var(--v2-muted)] whitespace-nowrap">
                          <TruncatedText text={b.address || "—"} maxWidthClass="max-w-[240px]" />
                        </td>
                        <td data-field="Hotline liên hệ" className="text-sm base-mono text-[var(--v2-ink)] whitespace-nowrap">
                          <TruncatedText text={b.phone || "—"} maxWidthClass="max-w-[150px]" />
                        </td>
                        <td data-field="Trạng thái" className="whitespace-nowrap">
                          <UnitStatus unit={b} />
                        </td>
                        <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                          <RecordDetailAction code={`CS-${String(b.id).padStart(3, "0")}`} to={withSource(`/admin/topology/branches/${b.id}`)}
                            items={[
                              {
                                label: "Thêm khoa chuyên môn",
                                icon: "add",
                                onClick: () => openAddDeptModal(b),
                              },
                              {
                                label: "Chỉnh sửa cơ sở",
                                icon: "edit-2",
                                onClick: () => openEditModal("branch", b),
                              },
                              { divider: true },
                              {
                                label: "Xóa cơ sở",
                                icon: "trash",
                                variant: "destructive",
                                onClick: () => requestDelete("branches", b),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={Math.ceil(flatBranches.length / pageSize) || 1}
            totalItems={flatBranches.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />
        </div>
      ) : activeTab === "departments" ? (
        /* ================= TAB BẢNG KHOA (FLAT) ================= */
        <div>
          <div className="overflow-x-auto base-table-container">
            <table className="base-table w-full">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Mã khoa</th>
                  <th className="whitespace-nowrap">Tên khoa chuyên môn</th>
                  <th className="whitespace-nowrap">Phân loại khoa</th>
                  <th className="whitespace-nowrap">Trực thuộc cơ sở</th>
                  <th className="whitespace-nowrap">Mô tả lâm sàng</th>
                  <th className="whitespace-nowrap">Trạng thái</th>
                  <th className="text-right w-16 whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {paginatedDepts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8">
                      <EmptyState
                        icon="health"
                        title="Không có khoa phù hợp"
                        description="Thử xóa từ khóa tìm kiếm để xem toàn bộ danh sách khoa."
                      />
                    </td>
                  </tr>
                ) : (
                  paginatedDepts.map((d) => (
                    <tr key={d.id}>
                      <td data-field="Mã khoa" className="base-mono font-semibold text-sm text-[var(--dm-accent)] whitespace-nowrap">
                        KH-{String(d.id).padStart(3, "0")}
                      </td>
                      <td data-field="Tên khoa chuyên môn" className="font-semibold text-sm text-[var(--v2-ink)] whitespace-nowrap">
                        <TruncatedText text={d.name} maxWidthClass="max-w-[230px]" />
                      </td>
                      <td data-field="Phân loại khoa" className="whitespace-nowrap">
                        <StatusBadge variant="info" label={d.type || "Lâm sàng"} />
                      </td>
                      <td data-field="Trực thuộc cơ sở" className="text-sm font-medium text-[var(--v2-ink)] whitespace-nowrap">
                        <TruncatedText text={getBranchName(d.branch_id)} maxWidthClass="max-w-[210px]" />
                      </td>
                      <td data-field="Mô tả lâm sàng" className="text-sm text-[var(--v2-muted)] whitespace-nowrap">
                        <TruncatedText text={d.description || "Chuyên khoa lâm sàng"} maxWidthClass="max-w-[220px]" />
                      </td>
                      <td data-field="Trạng thái" className="whitespace-nowrap">
                        <UnitStatus unit={d} />
                      </td>
                      <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                        <RecordDetailAction code={`KH-${String(d.id).padStart(3, "0")}`} to={withSource(`/admin/topology/departments/${d.id}`)}
                          items={[
                            {
                              label: "Thêm phòng khám",
                              icon: "add",
                              onClick: () => openAddRoomModal(d),
                            },
                            {
                              label: "Chỉnh sửa khoa",
                              icon: "edit-2",
                              onClick: () => openEditModal("department", d),
                            },
                            { divider: true },
                            {
                              label: "Xóa khoa",
                              icon: "trash",
                              variant: "destructive",
                              onClick: () => requestDelete("departments", d),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={Math.ceil(flatDepartments.length / pageSize) || 1}
            totalItems={flatDepartments.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />
        </div>
      ) : (
        /* ================= TAB BẢNG PHÒNG KHÁM (FLAT) ================= */
        <div>
          <div className="overflow-x-auto base-table-container">
            <table className="base-table w-full">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Mã phòng</th>
                  <th className="whitespace-nowrap">Tên phòng khám / Chức năng</th>
                  <th className="whitespace-nowrap">Khoa phụ trách</th>
                  <th className="whitespace-nowrap">Cơ sở trực thuộc</th>
                  <th className="whitespace-nowrap">Trạng thái</th>
                  <th className="text-right w-16 whitespace-nowrap sticky-action-col"><span className="sr-only">Thao tác</span></th>
                </tr>
              </thead>
              <tbody>
                {paginatedRooms.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8">
                      <EmptyState
                        icon="element-plus"
                        title="Không có phòng khám phù hợp"
                        description="Thử xóa từ khóa tìm kiếm để xem toàn bộ danh sách phòng khám."
                      />
                    </td>
                  </tr>
                ) : (
                  paginatedRooms.map((r) => (
                    <tr key={r.id}>
                      <td data-field="Mã phòng" className="base-mono font-semibold text-sm text-[var(--dm-accent)] whitespace-nowrap">
                        PK-{String(r.id).padStart(3, "0")}
                      </td>
                      <td data-field="Tên phòng khám / Chức năng" className="font-semibold text-sm text-[var(--v2-ink)] whitespace-nowrap">
                        <TruncatedText text={r.name} maxWidthClass="max-w-[230px]" />
                      </td>
                      <td data-field="Khoa phụ trách" className="text-sm font-medium text-[var(--v2-ink)] whitespace-nowrap">
                        <TruncatedText text={getDeptName(r.department_id, r.branch_id)} maxWidthClass="max-w-[220px]" />
                      </td>
                      <td data-field="Cơ sở trực thuộc" className="text-sm text-[var(--v2-muted)] whitespace-nowrap">
                        <TruncatedText text={getBranchName(r.branch_id)} maxWidthClass="max-w-[210px]" />
                      </td>
                      <td data-field="Trạng thái" className="whitespace-nowrap">
                        <UnitStatus unit={r} />
                      </td>
                      <td data-field="Thao tác" className="text-right whitespace-nowrap sticky-action-col">
                        <RecordDetailAction code={`PK-${String(r.id).padStart(3, "0")}`} to={withSource(`/admin/topology/rooms/${r.id}`)}
                          items={[
                            {
                              label: "Chỉnh sửa phòng",
                              icon: "edit-2",
                              onClick: () => openEditModal("room", r),
                            },
                            { divider: true },
                            {
                              label: "Xóa phòng khám",
                              icon: "trash",
                              variant: "destructive",
                              onClick: () => requestDelete("rooms", r),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={currentPage}
            totalPages={Math.ceil(flatRooms.length / pageSize) || 1}
            totalItems={flatRooms.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      </div>

      {/* 4. MODAL TẠO MỚI (Cơ sở / Khoa / Phòng khám) */}
      <Modal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={
          createType === "branch"
            ? "Khởi tạo cơ sở bệnh viện mới"
            : createType === "department"
            ? "Thêm khoa chuyên môn mới"
            : "Thêm phòng khám mới"
        }
        size="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowCreateModal(false)}>
              Hủy
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={saving} disabled={saving} form="topology-create-form">
              Lưu đơn vị
            </Button>
          </>
        }
      >
        <form id="topology-create-form" onSubmit={submit(handleCreate)} className="space-y-4 text-xs">
          <div>
            <label htmlFor="topo-c-name" className="block text-gray-700 font-bold mb-1">
              {createType === "branch"
                ? "Tên cơ sở bệnh viện "
                : createType === "department"
                ? "Tên khoa chuyên môn "
                : "Tên phòng khám / Chức năng "}
              <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="topo-c-name"
              type="text"
              required
              value={createItem.name}
              onChange={(e) => setCreateItem({ ...createItem, name: e.target.value })}
              placeholder={
                createType === "branch"
                  ? "VD: Bệnh viện Da liễu Trung ương - Cơ sở 2"
                  : createType === "department"
                  ? "VD: Khoa Dị Ứng & Miễn Dịch Lâm Sàng"
                  : "VD: Phòng Khám Tiếp Đón Ban Đầu"
              }
              className="base-input text-sm"
            />
          </div>

          {createType === "branch" && (
            <>
              <div>
                <label htmlFor="topo-c-addr" className="block text-gray-700 font-bold mb-1">
                  Địa chỉ trụ sở <span className="text-[#DC2626]" aria-hidden="true">*</span>
                </label>
                <input
                  id="topo-c-addr"
                  type="text"
                  required
                  value={createItem.detail}
                  onChange={(e) => setCreateItem({ ...createItem, detail: e.target.value })}
                  placeholder="VD: 15A Phương Mai, Đống Đa, Hà Nội"
                  className="base-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="topo-c-phone" className="block text-gray-700 font-bold mb-1">
                  Hotline cơ sở <span className="text-[#DC2626]" aria-hidden="true">*</span>
                </label>
                <input
                  id="topo-c-phone"
                  type="text"
                  required
                  value={createItem.phone}
                  onChange={(e) => setCreateItem({ ...createItem, phone: e.target.value })}
                  placeholder="02432237777"
                  className="base-input base-mono text-sm"
                />
              </div>
            </>
          )}

          {createType === "department" && (
            <>
              <div>
                <label htmlFor="topo-c-branch" className="block text-gray-700 font-bold mb-1">
                  Cơ sở trực thuộc <span className="text-[#DC2626]" aria-hidden="true">*</span>
                </label>
                <Select
                  id="topo-c-branch"
                  searchable
                  value={createItem.branchId}
                  disabled={createItem.lockedParent}
                  onChange={(e) => setCreateItem({ ...createItem, branchId: e.target.value })}
                  className="text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      CS-{b.id}: {b.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="topo-c-dtype" className="block text-gray-700 font-bold mb-1">
                  Phân loại khoa *
                </label>
                <Select
                  id="topo-c-dtype"
                  value={createItem.departmentType}
                  onChange={(e) => setCreateItem({ ...createItem, departmentType: e.target.value })}
                  className="text-sm"
                >
                  {DEPT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="topo-c-desc" className="block text-gray-700 font-bold mb-1">
                  Mô tả chuyên môn
                </label>
                <textarea
                  id="topo-c-desc"
                  rows={2}
                  value={createItem.detail}
                  onChange={(e) => setCreateItem({ ...createItem, detail: e.target.value })}
                  placeholder="Mô tả chức năng khám và điều trị mày đay..."
                  className="base-textarea text-sm"
                />
              </div>
            </>
          )}

          {createType === "room" && (
            <div>
              <label htmlFor="topo-c-dept" className="block text-gray-700 font-bold mb-1">
                Khoa phụ trách *
              </label>
              <Select
                id="topo-c-dept"
                searchable
                value={createItem.departmentId}
                disabled={createItem.lockedParent}
                onChange={(e) => setCreateItem({ ...createItem, departmentId: e.target.value })}
                className="text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    KH-{d.id}: {d.name} ({getBranchName(d.branch_id)})
                  </option>
                ))}
              </Select>
            </div>
          )}
        </form>
      </Modal>

      {/* 5. MODAL CHỈNH SỬA (Cơ sở / Khoa / Phòng khám) */}
      <Modal
        open={showEditModal}
        onClose={() => setShowEditModal(false)}
        title={`Chỉnh sửa ${editType === "branch" ? "cơ sở" : editType === "department" ? "khoa" : "phòng khám"}`}
        size="md"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setShowEditModal(false)}>
              Hủy
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={saving} disabled={saving} form="topology-edit-form">
              Cập nhật
            </Button>
          </>
        }
      >
        <form id="topology-edit-form" onSubmit={submit(handleEdit)} className="space-y-4 text-xs">
          <div>
            <label htmlFor="topo-e-name" className="block text-gray-700 font-bold mb-1">
              Tên đơn vị *
            </label>
            <input
              id="topo-e-name"
              type="text"
              required
              value={editItem.name}
              onChange={(e) => setEditItem({ ...editItem, name: e.target.value })}
              className="base-input text-sm"
            />
          </div>

          {editType === "branch" && (
            <>
              <div>
                <label htmlFor="topo-e-addr" className="block text-gray-700 font-bold mb-1">
                  Địa chỉ trụ sở
                </label>
                <input
                  id="topo-e-addr"
                  type="text"
                  value={editItem.detail}
                  onChange={(e) => setEditItem({ ...editItem, detail: e.target.value })}
                  className="base-input text-sm"
                />
              </div>
              <div>
                <label htmlFor="topo-e-phone" className="block text-gray-700 font-bold mb-1">
                  Hotline
                </label>
                <input
                  id="topo-e-phone"
                  type="text"
                  value={editItem.phone}
                  onChange={(e) => setEditItem({ ...editItem, phone: e.target.value })}
                  className="base-input base-mono text-sm"
                />
              </div>
            </>
          )}

          {editType === "department" && (
            <>
              <div>
                <label htmlFor="topo-e-dtype" className="block text-gray-700 font-bold mb-1">
                  Phân loại khoa *
                </label>
                <Select
                  id="topo-e-dtype"
                  value={editItem.departmentType}
                  onChange={(e) => setEditItem({ ...editItem, departmentType: e.target.value })}
                  className="text-sm"
                >
                  {DEPT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="topo-e-desc" className="block text-gray-700 font-bold mb-1">
                  Mô tả lâm sàng
                </label>
                <input
                  id="topo-e-desc"
                  type="text"
                  value={editItem.detail}
                  onChange={(e) => setEditItem({ ...editItem, detail: e.target.value })}
                  className="base-input text-sm"
                />
              </div>
            </>
          )}

          {editType === "room" && (
            <div>
              <label htmlFor="topo-e-dept" className="block text-gray-700 font-bold mb-1">
                Khoa phụ trách
              </label>
              <Select
                id="topo-e-dept"
                searchable
                value={editItem.departmentId}
                onChange={(e) => setEditItem({ ...editItem, departmentId: e.target.value })}
                className="text-sm"
              >
                <option value="">-- Chưa phân khoa --</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    KH-{d.id}: {d.name} ({getBranchName(d.branch_id)})
                  </option>
                ))}
              </Select>
            </div>
          )}
        </form>
      </Modal>

      {/* Confirm xóa đơn vị */}
      <ConfirmDialog
        open={Boolean(confirmDeleteTarget)}
        onClose={() => setConfirmDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Xác nhận xóa đơn vị"
        message={
          confirmDeleteTarget
            ? `Bạn có chắc chắn muốn xóa ${confirmDeleteTarget.typeLabel} "${confirmDeleteTarget.item?.name}"?`
            : ""
        }
        confirmLabel="Xác nhận xóa"
        cancelLabel="Hủy bỏ"
        variant="destructive"
        loading={deletingUnit}
      />
    </div>
  );
}
