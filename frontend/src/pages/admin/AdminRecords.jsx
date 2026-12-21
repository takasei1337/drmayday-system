import {
  readSearchPages,
  filterAndRankEndToEnd,
} from "../../utils/searchUtils";
import RecordDetailAction from "../../components/common/RecordDetailAction";
import "../../ds2/AdminRecords.css";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  FolderHeart,
  Clock3,
  Stethoscope,
  CircleCheckBig,
  FileText,
} from "lucide-react";
import { RecordStatus, recordLabels } from "./AdminStatus";
import { adminService, medicalRecordService } from "../../services";
import { useList, useResource } from "../../hooks/useList";
import { withSource } from "../../utils/navigation";
import {
  ExpandableSearchForm,
  FilterPanel,
  Pagination,
  TableHeader,
} from "../../ds2/data";
import { Button, DatePicker, Select, Tooltip, TruncatedText } from "../../ds2";
import {
  CLINICAL_TYPE_FILTER_OPTIONS,
  inDateRange,
  isDateRangeInvalid,
  normalizeClinicalType,
} from "../../utils/filterUtils";
import { getClinicalTypeMeta } from "../../ds2/clinical";
import LoadState from "../../components/common/LoadState";

const filters = [
  ["all", "Tất cả", FolderHeart],
  ["pending", recordLabels.pending, Clock3],
  ["in_progress", recordLabels.in_progress, Stethoscope],
  ["completed", recordLabels.completed, CircleCheckBig],
  ["draft", recordLabels.draft, FileText],
];

function list(signal, status, page = 1, limit = 1) {
  return medicalRecordService.listRecords(
    {
      page,
      limit,
      ...(status !== "all" && { status }),
    },
    { signal, silent: true },
  );
}

function RecordRow({ record: r }) {
  const id = r.medical_record_id;
  const path = withSource(`/admin/records/${id}`);
  const name = r.patient_name || (r.patient_id ? `BN-${r.patient_id}` : "—");
  const clinicalMeta = getClinicalTypeMeta(r.clinical_type || r.loai_benh_an);
  const doctorName = r.assigned_doctor_id
    ? r.assigned_doctor_name || `BS-${r.assigned_doctor_id}`
    : null;
  const initials = name
    .trim()
    .split(/\s+/)
    .filter((_, i, a) => !i || i === a.length - 1)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  return (
    <tr>
      <td className="ar-col-code" data-label="Mã bệnh án">
        <span className="ar-ref">HS-{id}</span>
      </td>
      <td className="ar-col-patient">
        <div className="ar-patient">
          <span
            aria-hidden="true"
            className={"ar-avatar tone-" + (Number(r.patient_id || 0) % 4)}
          >
            {initials}
          </span>
          {r.patient_id ? (
            <Tooltip content={name} overflowOnly className="v2-truncate max-w-[180px]">
              <Link
                to={withSource(`/admin/users/${r.patient_id}`)}
                className="v2-truncate max-w-[180px] inline-block align-middle"
              >
                {name}
              </Link>
            </Tooltip>
          ) : (
            <TruncatedText text={name} maxWidthClass="max-w-[180px]" />
          )}
        </div>
      </td>
      <td className="ar-col-phone" data-label="Số điện thoại">
        <TruncatedText text={r.phone || "—"} maxWidthClass="max-w-[140px]" />
      </td>
      <td className="ar-col-type" data-label="Phân loại">
        <Tooltip content={clinicalMeta.label}>
          <span>{clinicalMeta.shortLabel}</span>
        </Tooltip>
      </td>
      <td className="ar-col-doctor" data-label="Bác sĩ phụ trách">
        {r.assigned_doctor_id ? (
          <Tooltip content={doctorName} overflowOnly className="v2-truncate max-w-[180px]">
            <Link
              to={withSource(`/admin/users/${r.assigned_doctor_id}`)}
              className="v2-truncate max-w-[180px] inline-block align-middle"
            >
              {doctorName}
            </Link>
          </Tooltip>
        ) : (
          <span className="ar-muted">Chưa phân công</span>
        )}
      </td>
      <td className="ar-col-date" data-label="Ngày tạo">
        {r.created_at ? (
          <Tooltip content={new Date(r.created_at).toLocaleString("vi-VN")}>
            <span>{new Date(r.created_at).toLocaleDateString("vi-VN")}</span>
          </Tooltip>
        ) : (
          "—"
        )}
      </td>
      <td className="ar-col-status" data-label="Trạng thái">
        <RecordStatus status={r.status} />
      </td>
      <td className="ar-col-actions">
        <RecordDetailAction code={`HS-${id}`} to={path} />
      </td>
    </tr>
  );
}

export default function AdminRecords() {
  const { params, page, limit, change, setPage, setLimit } = useList(10);
  const status =
    filters.find(([id]) => id === params.get("status"))?.[0] || "all";
  const type = params.get("type") || "all";
  const doctor = params.get("doctor") || "all";
  const fromDate = params.get("fromDate") || "";
  const toDate = params.get("toDate") || "";
  const [draft, setDraft] = useState(null);
  const dateError = isDateRangeInvalid(draft?.fromDate, draft?.toDate);
  const activeFilterCount =
    Number(status !== "all") +
    Number(type !== "all") +
    Number(doctor !== "all") +
    Number(Boolean(fromDate || toDate));
  const hasExtraFilter =
    type !== "all" || doctor !== "all" || Boolean(fromDate || toDate);
  const clearFilters = () =>
    change({ status: "", type: "", doctor: "", fromDate: "", toDate: "" });
  const search = params.get("q") ?? params.get("search") ?? "";
  const [query, setQuery] = useState(search.trim());
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);
  const doctorsResource = useResource(
    (signal) =>
      adminService.usersByRole(
        { role_id: 2, fetchAll: true },
        { signal, silent: true },
      ),
    [],
  );
  const patientsResource = useResource(
    (signal) =>
      adminService.usersByRole(
        { role_id: 4, fetchAll: true },
        { signal, silent: true },
      ),
    [],
  );
  // Avoid reloading every page on each keystroke. ID-only queries don't
  // require looking up missing patient names and phone numbers.
  const needAll = Boolean(query) || hasExtraFilter;
  const lookup = !needAll
    ? "off"
    : query && !/^hs[- .*0-9]+$/i.test(query)
      ? "patient"
      : "all";
  const matches = useResource(
    async (signal) => {
      if (lookup === "off") return [];
      const rows = await readSearchPages(
        (n, size) => list(signal, "all", n, size),
        (r) => r.medical_record_id,
        signal,
      );
      // Some deployments return only patient IDs on the record list.
      if (
        lookup === "patient" &&
        rows.some((r) => r.patient_id && (!r.patient_name || !r.phone))
      ) {
        const { items } = await adminService.usersByRole(
          { role_id: 4, search: query },
          { signal, silent: true },
        );
        const patients = new Map(items.map((p) => [String(p.user_id), p]));
        for (const row of rows) {
          const patient = patients.get(String(row.patient_id));
          if (patient) {
            row.patient_name ??= patient.full_name;
            row.phone ??= patient.phone;
          }
        }
      }
      return rows;
    },
    [lookup, lookup === "patient" ? query : ""],
  );
  const ranked = useMemo(
    () =>
      query
        ? filterAndRankEndToEnd(matches.data, query, (r) => [
            `HS-${r.medical_record_id}`,
            r.record_code,
            r.patient_id && `BN-${r.patient_id}`,
            r.patient_name,
            r.phone,
            r.assigned_doctor_name,
          ])
        : matches.data || [],
    [matches.data, query],
  );
  const normal = useResource(
    (signal) => (needAll ? null : list(signal, status, page, limit)),
    [status, needAll, page, limit],
  );
  const totals = useResource(
    (signal) => Promise.all(filters.map(async ([id]) => (await list(signal, id)).total)),
    [],
  );
  const doctorOptions = useMemo(() => {
    const map = new Map();
    for (const d of doctorsResource.data?.items || []) {
      if (d?.user_id != null) {
        map.set(String(d.user_id), d.full_name || `BS-${d.user_id}`);
      }
    }
    for (const r of [...(matches.data || []), ...(normal.data?.items || [])]) {
      if (r?.assigned_doctor_id != null && !map.has(String(r.assigned_doctor_id))) {
        map.set(
          String(r.assigned_doctor_id),
          r.assigned_doctor_name || `BS-${r.assigned_doctor_id}`,
        );
      }
    }
    return [...map.entries()]
      .sort((a, b) => a[1].localeCompare(b[1], "vi"))
      .map(([value, label]) => ({ value, label }));
  }, [doctorsResource.data, matches.data, normal.data]);
  const selected = ranked.filter(
    (r) =>
      (status === "all" || r.status === status) &&
      (type === "all" ||
        normalizeClinicalType(r.clinical_type || r.loai_benh_an) === type) &&
      (doctor === "all" ||
        (doctor === "unassigned"
          ? !r.assigned_doctor_id
          : String(r.assigned_doctor_id) === doctor)) &&
      inDateRange(r.created_at, fromDate, toDate),
  );
  const records = needAll
    ? {
        ...matches,
        data: {
          items: selected.slice((page - 1) * limit, page * limit),
          total: selected.length,
        },
      }
    : normal;
  const doctorNameMap = useMemo(() => {
    const map = new Map();
    for (const d of doctorsResource.data?.items || []) {
      if (d?.user_id != null) map.set(String(d.user_id), d.full_name);
    }
    return map;
  }, [doctorsResource.data]);
  const patientMap = useMemo(() => {
    const map = new Map();
    for (const p of patientsResource.data?.items || []) {
      if (p?.user_id != null) map.set(String(p.user_id), p);
    }
    return map;
  }, [patientsResource.data]);
  const rawItems = records.data?.items || [];
  const total = records.data?.total || 0;
  const items = useMemo(
    () =>
      rawItems.map((r) => {
        const p = r.patient_id != null ? patientMap.get(String(r.patient_id)) : null;
        const dName =
          r.assigned_doctor_id != null ? doctorNameMap.get(String(r.assigned_doctor_id)) : null;
        return {
          ...r,
          patient_name: r.patient_name || p?.full_name,
          phone: r.phone || p?.phone,
          assigned_doctor_name: r.assigned_doctor_name || dName,
        };
      }),
    [rawItems, patientMap, doctorNameMap],
  );
  return (
    <div className="ar-view">
      <h1>Quản lý bệnh án</h1>
      <div className="ar-filters" role="group" aria-label="Tổng quan bệnh án">
        {filters.map(([id, label, Icon], i) => (
          <button
            type="button"
            className="ar-stat"
            key={id}
            aria-pressed={status === id}
            onClick={() => change({ status: id === "all" ? "" : id })}
          >
            <span>
              <Icon size={22} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div>
              {label}
              <strong>{totals.data?.[i] ?? "—"}</strong>
            </div>
          </button>
        ))}
      </div>
      <section className="ar-panel">
        <TableHeader title="Danh sách bệnh án">
          <ExpandableSearchForm
            value={search}
            onChange={(value) => change({ q: value, search: "" }, true)}
            onSubmit={(value) => setQuery(value.trim())}
            historyScope="admin_records"
            ariaLabel="Tìm bệnh án"
            placeholder="Mã bệnh án, tên hoặc SĐT"
          />
          <FilterPanel
            open={Boolean(draft)}
            activeCount={activeFilterCount}
            onOpen={() => setDraft({ status, type, doctor, fromDate, toDate })}
            onCancel={() => setDraft(null)}
            onReset={() =>
              setDraft({
                status: "all",
                type: "all",
                doctor: "all",
                fromDate: "",
                toDate: "",
              })
            }
            onApply={() => {
              if (dateError) return;
              change({
                status: draft.status === "all" ? "" : draft.status,
                type: draft.type === "all" ? "" : draft.type,
                doctor: draft.doctor === "all" ? "" : draft.doctor,
                fromDate: draft.fromDate || "",
                toDate: draft.toDate || "",
              });
              setDraft(null);
            }}
          >
            <Select
              label="Trạng thái bệnh án"
              value={draft?.status ?? status}
              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
              options={filters.map(([value, label]) => ({ value, label }))}
            />
            <Select
              label="Phân loại thể bệnh"
              value={draft?.type ?? type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value })}
              options={CLINICAL_TYPE_FILTER_OPTIONS}
            />
            <Select
              label="Bác sĩ phụ trách"
              searchable
              value={draft?.doctor ?? doctor}
              onChange={(e) => setDraft({ ...draft, doctor: e.target.value })}
              options={[
                { value: "all", label: "Tất cả" },
                { value: "unassigned", label: "Chưa phân công" },
                ...doctorOptions,
              ]}
            />
            <div className="v2-filter-row">
              <DatePicker
                label="Từ ngày tạo"
                value={draft?.fromDate ?? fromDate}
                max={draft?.toDate || undefined}
                onChange={(e) =>
                  setDraft({ ...draft, fromDate: e.target.value })
                }
              />
              <DatePicker
                label="Đến ngày tạo"
                value={draft?.toDate ?? toDate}
                min={draft?.fromDate || undefined}
                onChange={(e) => setDraft({ ...draft, toDate: e.target.value })}
              />
            </div>
            {dateError && (
              <p role="alert" className="v2-field-error">
                Ngày bắt đầu không được lớn hơn ngày kết thúc.
              </p>
            )}
          </FilterPanel>
          {activeFilterCount > 0 && (
            <Button variant="ghost" onClick={clearFilters}>
              Xóa bộ lọc
            </Button>
          )}
        </TableHeader>
        <LoadState {...records}>
          {items.length ? (
            <div className="ar-scroll">
              <table aria-label="Danh sách bệnh án">
                <thead>
                  <tr>
                    {[
                      "Mã bệnh án",
                      "Bệnh nhân",
                      "Số điện thoại",
                      "Phân loại",
                      "Bác sĩ phụ trách",
                      "Ngày tạo",
                      "Trạng thái",
                    ].map((title) => (
                      <th key={title} scope="col">
                        {title}
                      </th>
                    ))}
                    <th scope="col">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((record) => (
                    <RecordRow key={record.medical_record_id} record={record} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ar-empty">Không tìm thấy bệnh án phù hợp.</p>
          )}
          <Pagination
            totalItems={total}
            currentPage={page}
            pageSize={limit}
            onPageChange={setPage}
            onPageSizeChange={setLimit}
          />
        </LoadState>
      </section>
    </div>
  );
}
