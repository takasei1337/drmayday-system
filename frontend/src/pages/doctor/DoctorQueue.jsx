import RecordDetailAction from "../../components/common/RecordDetailAction";
import "../../ds2/Queue.css";
import { useList, useResource } from "../../hooks/useList";
import { withSource } from "../../utils/navigation";
import { useState } from "react";
import { LoaderCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { doctorService, getStoredUser } from "../../services";

import {
  FilterPanel,
  TableHeader,
  Button,
  Avatar,
  getClinicalTypeMeta,
  Select,
  ExpandableSearchForm,
  Tooltip,
  TruncatedText,
  TableSkeleton,
  EmptyState,
  Pagination,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Card,
  Badge,
  Alert,
} from "../../ds2/index";
import { UAS7_BANDS, getUas7Band } from "../../utils/uas7";
import { filterAndRankEndToEnd } from "../../utils/searchUtils";
import {
  CLINICAL_TYPE_FILTER_OPTIONS,
  normalizeClinicalType,
} from "../../utils/filterUtils";

const queueStatuses = [
  { id: "pending", label: "Chờ tiếp nhận" },
  { id: "in_progress", label: "Đang phụ trách" },
  { id: "completed", label: "Hoàn thành" },
];
const scoreBands = [...UAS7_BANDS].reverse().concat(getUas7Band(null));

function QueueSummary({ records, selected, onSelect }) {
  const counts = new Map();
  for (const row of records) {
    const { key } = getUas7Band(row.uas7_total);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const bands = scoreBands.filter((b) => counts.has(b.key));
  let end = 0;
  const arcs = bands.map((b) => {
    const start = end;
    const size = (counts.get(b.key) * 100) / records.length;
    end += size;
    return (
      <circle
        key={b.key}
        cx="90"
        cy="90"
        r="72"
        pathLength="100"
        stroke={b.barColor}
        strokeDasharray={bands.length === 1 ? undefined : `${size - Math.min(0.8, size / 3)} 100`}
        strokeDashoffset={-start}
      />
    );
  });
  return (
    <section className="v2-q-summary" aria-labelledby="queue-summary-title">
      <div className="v2-q-total">
        <h2 id="queue-summary-title">Tổng quan ca khám</h2>
        <strong>{records.length}</strong>
        <span>ca khám</span>
      </div>
      <div className="v2-q-ring" aria-hidden="true">
        <svg viewBox="0 0 180 180" fill="none">
          <g strokeWidth="22" transform="rotate(-90 90 90)">
            <circle cx="90" cy="90" r="72" stroke="var(--v2-line)" />
            {arcs}
          </g>
        </svg>
      </div>
      <div className="v2-q-breakdown">
        <h3>Mức độ UAS7</h3>
        <div
          className="v2-q-legend"
          role="group"
          aria-label="Lọc theo mức độ UAS7"
        >
          {bands.map((b) => {
            const count = counts.get(b.key);
            return (
              <button
                key={b.key}
                type="button"
                aria-pressed={selected === b.key}
                onClick={() => onSelect(selected === b.key ? null : b.key)}
              >
                <span>{b.shortLabel}</span>
                <strong>{count}</strong>
                <span className="v2-q-track" aria-hidden="true">
                  <i
                    style={{
                      width: (count * 100) / records.length + "%",
                      background: b.barColor,
                    }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function mapQueueRow(r) {
  return {
    id: String(r.medical_record_id || r.patient_id),
    medical_record_id: r.medical_record_id ? String(r.medical_record_id) : null,
    record_code: r.record_code || `BN-${r.patient_id}`,
    patient_id: String(r.patient_id),
    patient_name: r.patient_name || "Bệnh nhân",
    patient_phone: r.phone || "",
    clinical_type: r.clinical_type,
    room_name: r.room_name || "—",
    assigned_doctor_id: r.assigned_doctor_id,
    assigned_doctor_name: r.assigned_doctor_name || "Chưa phân công",
    status: r.status || "pending",
    uas7_total: r.uas7_total,
  };
}

export default function DoctorQueue() {
  const navigate = useNavigate();
  const {
    params,
    page: currentPage,
    limit: pageSize,
    setPage: setCurrentPage,
    setLimit: setPageSize,
    change,
  } = useList(5);
  const filter =
    queueStatuses.find((item) => item.id === params.get("status"))?.id ?? "all";
  const uasFilter = params.get("uas") || "all";
  const typeFilter = params.get("type") || "all";
  const roomFilter = params.get("room") || "all";
  const doctorFilter = params.get("doctor") || "all";
  const sortBy = params.get("sort") || "uas7_desc";
  const search = params.get("q") || "";
  const doctorId = getStoredUser().user_id;
  const state = useResource(
    async (signal) => {
      // The server limits each response to 200 cases. Keep the same coverage
      // as the separate status views, even when one status dominates.
      const batches = await Promise.all(
        queueStatuses.map(({ id }) =>
          doctorService.getQueue(
            { status: id, include_completed: "true" },
            { signal, silent: true },
          ),
        ),
      );
      const records = new Map();
      for (const batch of batches) {
        for (const row of batch) {
          const r = mapQueueRow(row);
          if (!queueStatuses.some((item) => item.id === r.status)) continue;
          if (
            r.status === "in_progress" &&
            (!r.assigned_doctor_id ||
              Number(r.assigned_doctor_id) !== Number(doctorId))
          )
            continue;
          records.set(r.id, r);
        }
      }
      return [...records.values()];
    },
    [doctorId],
  );
  const { loading, data: records = [], retry: loadQueue } = state;
  const handleSearchChange = (q) => change({ q }, true);
  const [accepting, setAccepting] = useState(false);
  const [draft, setDraft] = useState(null);
  const closeFilters = () => setDraft(null);
  const applyFilters = () => {
    change({
      status: draft.status === "all" ? null : draft.status,
      uas: draft.uas === "all" ? null : draft.uas,
      type: draft.type === "all" ? null : draft.type,
      room: draft.room === "all" ? null : draft.room,
      doctor: draft.doctor === "all" ? null : draft.doctor,
      sort: draft.sort === "uas7_desc" ? null : draft.sort,
    });
    closeFilters();
  };
  const activeFilterCount =
    Number(filter !== "all") +
    Number(uasFilter !== "all") +
    Number(typeFilter !== "all") +
    Number(roomFilter !== "all") +
    Number(doctorFilter !== "all") +
    Number(sortBy !== "uas7_desc");
  const roomOptions = [
    ...new Set(
      records
        .map((r) => r.room_name)
        .filter((name) => name && name !== "—"),
    ),
  ].sort((a, b) => a.localeCompare(b, "vi"));
  const doctorOptions = [
    ...new Set(
      records
        .map((r) => r.assigned_doctor_name)
        .filter((name) => name && name !== "Chưa phân công"),
    ),
  ].sort((a, b) => a.localeCompare(b, "vi"));
  const hasAnyFilter = activeFilterCount > 0;
  const groupRecords =
    filter === "all" ? records : records.filter((r) => r.status === filter);
  const showDoctor = groupRecords.some(
    (r) => r.assigned_doctor_id || r.assigned_doctor_name !== "Chưa phân công",
  );
  const searchScoped = filterAndRankEndToEnd(groupRecords, search, (r) => [
    r.record_code,
    r.medical_record_id,
    r.patient_name,
    r.patient_phone,
    r.room_name,
    r.assigned_doctor_name,
  ]);

  const filtered = searchScoped
    .filter((r) => {
      return (
        (uasFilter === "all" || getUas7Band(r.uas7_total).key === uasFilter) &&
        (typeFilter === "all" ||
          normalizeClinicalType(r.clinical_type) === typeFilter) &&
        (roomFilter === "all" || r.room_name === roomFilter) &&
        (doctorFilter === "all" ||
          (doctorFilter === "unassigned"
            ? !r.assigned_doctor_id ||
              r.assigned_doctor_name === "Chưa phân công"
            : r.assigned_doctor_name === doctorFilter))
      );
    })
    .sort((a, b) => {
      const sa =
        a.uas7_total !== null && a.uas7_total !== undefined
          ? Number(a.uas7_total)
          : -1;
      const sb =
        b.uas7_total !== null && b.uas7_total !== undefined
          ? Number(b.uas7_total)
          : -1;
      if (sortBy === "uas7_desc") {
        if (sb !== sa) return sb - sa;
      } else if (sortBy === "uas7_asc") {
        const va = sa < 0 ? 999 : sa;
        const vb = sb < 0 ? 999 : sb;
        if (va !== vb) return va - vb;
      }
      return String(a.patient_name).localeCompare(String(b.patient_name));
    });

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const visiblePage = Math.min(currentPage, totalPages);
  const paginatedRecords = filtered.slice(
    (visiblePage - 1) * pageSize,
    visiblePage * pageSize,
  );

  const handleAssignToMe = async (record) => {
    if (!record.medical_record_id) return;
    if (accepting) return;
    setAccepting(record.medical_record_id);
    try {
      await doctorService.acceptRecord(record.medical_record_id);
      toast.success("Đã tiếp nhận " + record.record_code);
      handleOpenDetail(record);
    } catch (error) {
      toast.error(
        error.message || "Không nhận được ca. Đang tải lại danh sách.",
      );
      loadQueue();
    } finally {
      setAccepting(false);
    }
  };

  const handleOpenDetail = (record) => {
    navigate(
      withSource(
        record.medical_record_id
          ? "/doctor/overview?recordId=" + record.medical_record_id
          : "/doctor/patients/" + record.patient_id,
      ),
    );
  };

  return (
    <div className="v2-queue">
      <header className="v2-q-head">
        <h1>Ca khám</h1>
      </header>
      <div className="v2-q-grid">
        {records.length > 0 && (
          <QueueSummary
            records={records}
            selected={uasFilter}
            onSelect={(uas) => change({ uas })}
          />
        )}
        <Card padding="none">
          <TableHeader title="Danh sách ca">
            <ExpandableSearchForm
              value={search}
              onChange={handleSearchChange}
              onSubmit={handleSearchChange}
              historyScope="doctor_queue"
              placeholder="Mã hồ sơ, tên, SĐT"
              ariaLabel="Tìm kiếm hồ sơ trong hàng đợi"
            />
            <div className="v2-q-filters">
              <FilterPanel
                open={Boolean(draft)}
                activeCount={activeFilterCount}
                onOpen={() =>
                  setDraft({
                    status: filter,
                    uas: uasFilter,
                    type: typeFilter,
                    room: roomFilter,
                    doctor: doctorFilter,
                    sort: sortBy,
                  })
                }
                onCancel={closeFilters}
                onReset={() =>
                  setDraft({
                    status: "all",
                    uas: "all",
                    type: "all",
                    room: "all",
                    doctor: "all",
                    sort: "uas7_desc",
                  })
                }
                onApply={applyFilters}
              >
                <Select
                  label="Trạng thái ca khám"
                  value={draft?.status ?? filter}
                  onChange={(e) =>
                    setDraft({ ...draft, status: e.target.value })
                  }
                >
                  <option value="all">Tất cả trạng thái</option>
                  {queueStatuses.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Thể bệnh"
                  value={draft?.type ?? typeFilter}
                  onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                  options={CLINICAL_TYPE_FILTER_OPTIONS}
                />
                <Select
                  label="Mức độ UAS7"
                  value={draft?.uas ?? uasFilter}
                  onChange={(e) => setDraft({ ...draft, uas: e.target.value })}
                >
                  <option value="all">Tất cả mức độ</option>
                  {scoreBands.map((b) => (
                    <option key={b.key} value={b.key}>
                      {b.key === "unrecorded"
                        ? b.label
                        : `${b.label} (${b.rangeLabel})`}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Phòng khám"
                  value={draft?.room ?? roomFilter}
                  onChange={(e) => setDraft({ ...draft, room: e.target.value })}
                >
                  <option value="all">Tất cả phòng khám</option>
                  {roomOptions.map((roomName) => (
                    <option key={roomName} value={roomName}>
                      {roomName}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Bác sĩ phụ trách"
                  value={draft?.doctor ?? doctorFilter}
                  onChange={(e) =>
                    setDraft({ ...draft, doctor: e.target.value })
                  }
                >
                  <option value="all">Tất cả</option>
                  <option value="unassigned">Chưa phân công</option>
                  {doctorOptions.map((docName) => (
                    <option key={docName} value={docName}>
                      {docName}
                    </option>
                  ))}
                </Select>
                <Select
                  label="Thứ tự ưu tiên"
                  value={draft?.sort ?? sortBy}
                  onChange={(e) => setDraft({ ...draft, sort: e.target.value })}
                >
                  <option value="uas7_desc">UAS7 giảm dần</option>
                  <option value="uas7_asc">UAS7 tăng dần</option>
                  <option value="name_asc">Tên từ A đến Z</option>
                </Select>
              </FilterPanel>
              {activeFilterCount > 0 && (
                <Button
                  variant="ghost"
                  onClick={() =>
                    change({
                      status: null,
                      uas: null,
                      type: null,
                      room: null,
                      doctor: null,
                      sort: null,
                    })
                  }
                >
                  Xóa bộ lọc
                </Button>
              )}
            </div>
          </TableHeader>

          {state.error ? (
            <Alert
              variant="error"
              message="Không tải được danh sách ca khám."
              actions={[{ label: "Thử lại", onClick: loadQueue }]}
            />
          ) : loading ? (
            <TableSkeleton rows={5} cols={6} />
          ) : !paginatedRecords.length ? (
            <EmptyState
              icon="document"
              title={
                search || hasAnyFilter
                  ? "Không tìm thấy ca phù hợp"
                  : "Chưa có ca khám"
              }
              description={
                search || hasAnyFilter ? (
                  <span className="flex flex-wrap justify-center gap-3">
                    <button
                      type="button"
                      className="underline min-h-11"
                      onClick={() =>
                        change({
                          q: null,
                          status: null,
                          uas: null,
                          type: null,
                          room: null,
                          doctor: null,
                          sort: null,
                        })
                      }
                    >
                      Xóa từ khóa và bộ lọc
                    </button>
                    {search.trim() && (
                      <button
                        type="button"
                        className="underline min-h-11"
                        onClick={() =>
                          navigate(
                            "/doctor/patients?q=" + encodeURIComponent(search),
                          )
                        }
                      >
                        Tìm trong danh sách bệnh nhân
                      </button>
                    )}
                  </span>
                ) : (
                  ""
                )
              }
            />
          ) : (
            <>
              <Table
                stickyActions
                minWidth={showDoctor ? 1120 : 940}
                aria-label="Danh sách ca khám"
              >
                <TableHead>
                  <TableRow>
                    <TableCell header className="v2-q-col-code">
                      Mã hồ sơ
                    </TableCell>
                    <TableCell
                      header
                      className="v2-q-col-patient"
                      sortable
                      sortDir={sortBy === "name_asc" ? "asc" : null}
                      onSort={() => change({ sort: "name_asc" })}
                    >
                      Bệnh nhân
                    </TableCell>
                    <TableCell header className="v2-q-col-phone">
                      Số điện thoại
                    </TableCell>
                    <TableCell header className="v2-q-col-type">
                      Thể bệnh
                    </TableCell>
                    <TableCell
                      header
                      className="v2-q-col-score"
                      sortable
                      sortDir={
                        sortBy === "uas7_asc"
                          ? "asc"
                          : sortBy === "uas7_desc"
                            ? "desc"
                            : null
                      }
                      onSort={() =>
                        change({
                          sort: sortBy === "uas7_desc" ? "uas7_asc" : null,
                        })
                      }
                    >
                      UAS7 (0–42)
                    </TableCell>
                    <TableCell header className="v2-q-col-room">
                      Phòng khám
                    </TableCell>
                    {showDoctor && (
                      <TableCell header className="v2-q-col-doctor">
                        Bác sĩ phụ trách
                      </TableCell>
                    )}
                    <TableCell header className="v2-q-col-status">
                      Trạng thái
                    </TableCell>
                    <TableCell header className="v2-q-col-actions">
                      <span className="sr-only">Thao tác</span>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedRecords.map((r) => {
                    const band = getUas7Band(r.uas7_total);
                    const hasScore =
                      r.uas7_total !== null && r.uas7_total !== undefined;
                    const clinicalMeta = getClinicalTypeMeta(r.clinical_type);
                    const pending =
                      r.status === "pending" && r.medical_record_id;
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="v2-q-col-code" data-label="Mã hồ sơ">
                          <span className="v2-q-code">{r.record_code}</span>
                        </TableCell>
                        <TableCell className="v2-q-col-patient">
                          <div className="v2-q-person">
                            <span aria-hidden="true">
                              <Avatar name={r.patient_name} size="md" />
                            </span>
                            <TruncatedText
                              text={r.patient_name}
                              maxWidthClass="max-w-[200px]"
                            />
                          </div>
                        </TableCell>
                        <TableCell className="v2-q-col-phone" data-label="Số điện thoại">
                          {r.patient_phone || "—"}
                        </TableCell>
                        <TableCell className="v2-q-col-type" data-label="Thể bệnh">
                          <Tooltip content={clinicalMeta.label}>
                            <span>{clinicalMeta.shortLabel}</span>
                          </Tooltip>
                        </TableCell>
                        <TableCell className="v2-q-col-score" data-label="UAS7 (0–42)">
                          <span className="v2-q-score">
                            {hasScore && <strong>{r.uas7_total}</strong>}
                            <Tooltip
                              content={
                                hasScore
                                  ? `${band.label} (${r.uas7_total}/42 điểm)`
                                  : band.label
                              }
                            >
                              <Badge
                                size="sm"
                                style={{
                                  backgroundColor: band.bg,
                                  color: `color-mix(in srgb, ${band.fg} 76%, black)`,
                                }}
                              >
                                {band.shortLabel}
                              </Badge>
                            </Tooltip>
                          </span>
                        </TableCell>
                        <TableCell className="v2-q-col-room" data-label="Phòng khám">
                          <TruncatedText
                            text={r.room_name}
                            maxWidthClass="max-w-[160px]"
                          />
                        </TableCell>
                        {showDoctor && (
                          <TableCell className="v2-q-col-doctor" data-label="Bác sĩ phụ trách">
                            <TruncatedText
                              text={r.assigned_doctor_name}
                              maxWidthClass="max-w-[150px]"
                            />
                          </TableCell>
                        )}
                        <TableCell className="v2-q-col-status" data-label="Trạng thái">
                          <Badge variant={r.status} dot>
                            {
                              queueStatuses.find((item) => item.id === r.status)
                                ?.label
                            }
                          </Badge>
                        </TableCell>
                        <TableCell className="v2-q-col-actions">
                          <div className="v2-q-actions">
                            {pending && (
                              <button
                                className="v2-q-accept"
                                type="button"
                                disabled={Boolean(accepting)}
                                aria-label={`Tiếp nhận ${r.record_code}`}
                                onClick={() => handleAssignToMe(r)}
                              >
                                {accepting === r.medical_record_id && (
                                  <LoaderCircle size={15} className="v2-spinner" aria-hidden="true" />
                                )}
                                Tiếp nhận
                              </button>
                            )}
                            <RecordDetailAction
                              code={r.record_code}
                              onClick={() => handleOpenDetail(r)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>

              <Pagination
                currentPage={visiblePage}
                totalPages={totalPages}
                totalItems={filtered.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={(newSize) => {
                  setPageSize(newSize);
                }}
                pageSizeOptions={[5, 10, 20]}
              />
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
