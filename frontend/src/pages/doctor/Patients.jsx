import { useEffect, useState, useMemo } from "react";
import {
  readSearchPages,
  filterAndRankEndToEnd,
} from "../../utils/searchUtils";
import RecordDetailAction from "../../components/common/RecordDetailAction";
import {
  Avatar,
  ExpandableSearchForm,
  FilterPanel,
  TableHeader,
  Select,
  Input,
  DatePicker,
  Button,
  Pagination,
  StatusBadge,
  Tooltip,
  TruncatedText,
  getMedicalRecordStatusMeta,
  getClinicalTypeMeta,
} from "../../components/ui";
import { doctorService } from "../../services";
import { useList, useResource } from "../../hooks/useList";
import { withSource } from "../../utils/navigation";
import LoadState from "../../components/common/LoadState";
import "../../components/common/Records.css";
import "./clinical.css";
import {
  CLINICAL_TYPE_FILTER_OPTIONS,
  inDateRange,
  isDateRangeInvalid,
  normalizeClinicalType,
} from "../../utils/filterUtils";

const blank = {
  gender: "",
  minYear: "",
  maxYear: "",
  status: "",
  type: "",
  fromDate: "",
  toDate: "",
};
const genders = { male: "Nam", female: "Nữ" };
const normalize = (value) =>
  ({ Nam: "male", Nu: "female", Nữ: "female" })[value] || value;
const statuses = ["pending", "in_progress", "completed"];
const thisYear = new Date().getFullYear();

export default function Patients() {
  const { params, page, limit, change, setPage, setLimit } = useList();
  const query = params.get("q") || "";
  const [keyword, setKeyword] = useState(query);
  const [draft, setDraft] = useState(null);
  const filters = Object.fromEntries(
    Object.keys(blank).map((k) => [k, params.get(k) || ""]),
  );
  const { gender, minYear, maxYear, status, type, fromDate, toDate } = filters;
  const active = Object.values(filters).filter(Boolean).length;
  const searching = !!(keyword.trim() || active);
  const dateError = isDateRangeInvalid(draft?.fromDate, draft?.toDate);
  const yearError =
    draft &&
    [draft.minYear, draft.maxYear].some(
      (y) => y && (!Number.isInteger(+y) || +y < 1900 || +y > thisYear),
    )
      ? `Nhập năm từ 1900 đến ${thisYear}.`
      : draft?.minYear && draft.maxYear && +draft.minYear > +draft.maxYear
        ? "Năm bắt đầu phải nhỏ hơn hoặc bằng năm kết thúc."
        : "";
  useEffect(() => {
    const t = setTimeout(() => setKeyword(query), query ? 300 : 0);
    return () => clearTimeout(t);
  }, [query]);
  const queue = useResource(
    (signal) =>
      doctorService.getQueue(
        { status: "all", include_completed: "true" },
        { signal, silent: true },
      ),
    [],
  );
  const recent = useMemo(() => {
    const map = new Map();
    for (const row of queue.data || []) {
      const key = String(row.patient_id);
      if (
        row.medical_record_id &&
        Number(row.medical_record_id) >
          Number(map.get(key)?.medical_record_id || 0)
      )
        map.set(key, row);
    }
    return map;
  }, [queue.data]);
  const state = useResource(
    async (signal) => {
      const load = (page, limit) =>
        doctorService.searchPatients({ page, limit }, { signal, silent: true });
      if (searching) return readSearchPages(load, (p) => p.user_id, signal);
      const result = await load(page, limit);
      if (!result.items.length && page > 1 && !result.total)
        result.total = (await load(1, limit)).total;
      return result;
    },
    [searching, searching ? 0 : page, searching ? 0 : limit],
  );
  const ranked = useMemo(() => {
    if (!searching || !Array.isArray(state.data)) return [];
    const matches = state.data.filter((p) => {
      const record = recent.get(String(p.user_id));
      return (
        (!gender || normalize(p.gender) === gender) &&
        (!minYear || Number(p.year_of_birth) >= +minYear) &&
        (!maxYear || (p.year_of_birth && +p.year_of_birth <= +maxYear)) &&
        (!status || record?.status === status) &&
        (!type || normalizeClinicalType(record?.clinical_type) === type) &&
        inDateRange(record?.created_at, fromDate, toDate)
      );
    });
    return filterAndRankEndToEnd(matches, keyword, (p) => [
      p.full_name,
      p.phone,
      `BN-${p.user_id}`,
      recent.get(String(p.user_id))?.record_code,
    ]);
  }, [
    searching,
    state.data,
    recent,
    keyword,
    gender,
    minYear,
    maxYear,
    status,
    type,
    fromDate,
    toDate,
  ]);
  const items = searching
    ? ranked.slice((page - 1) * limit, page * limit)
    : state.data?.items || [];
  const total = searching ? ranked.length : state.data?.total || 0;
  const loading =
    state.loading || keyword.trim() !== query.trim() || queue.loading;
  const bind = (key) => ({
    value: draft?.[key] || "",
    onChange: (e) => setDraft({ ...draft, [key]: e.target.value }),
  });
  return (
    <div className="mr-list doctor-directory space-y-5">
      <h1>Bệnh nhân</h1>
      <section className="ds-card">
        <TableHeader title={loading || state.error ? "Danh sách bệnh nhân" : `${total} bệnh nhân`}>
          <ExpandableSearchForm
            historyScope="doctor_patients"
            ariaLabel="Tìm bệnh nhân"
            placeholder="Mã BN, mã hồ sơ, tên hoặc SĐT"
            value={query}
            onChange={(q) => change({ q }, true)}
            onSubmit={setKeyword}
          />
          <FilterPanel
            open={!!draft}
            activeCount={active}
            onOpen={() => setDraft(filters)}
            onCancel={() => setDraft(null)}
            onReset={() => setDraft(blank)}
            onApply={() => {
              if (!yearError && !dateError) {
                change(draft);
                setDraft(null);
              }
            }}
          >
            <Select label="Giới tính" {...bind("gender")}>
              <option value="">Tất cả</option>
              <option value="female">Nữ</option>
              <option value="male">Nam</option>
            </Select>
            <div className="directory-years">
              <Input
                label="Năm sinh từ"
                type="number"
                min={1900}
                max={thisYear}
                {...bind("minYear")}
              />
              <Input
                label="Đến năm"
                type="number"
                min={1900}
                max={thisYear}
                {...bind("maxYear")}
              />
            </div>
            {yearError && (
              <p role="alert" className="v2-field-error">
                {yearError}
              </p>
            )}
            <Select label="Thể bệnh" {...bind("type")}>
              {CLINICAL_TYPE_FILTER_OPTIONS.map((opt) => (
                <option
                  key={opt.value}
                  value={opt.value === "all" ? "" : opt.value}
                >
                  {opt.label}
                </option>
              ))}
            </Select>
            <Select label="Trạng thái hồ sơ gần nhất" {...bind("status")}>
              <option value="">Tất cả</option>
              {statuses.map((s) => (
                <option key={s} value={s}>
                  {getMedicalRecordStatusMeta(s, { doctor: true }).label}
                </option>
              ))}
            </Select>
            <div className="v2-filter-row">
              <DatePicker
                label="Ngày tạo từ"
                max={draft?.toDate || undefined}
                {...bind("fromDate")}
              />
              <DatePicker
                label="Đến ngày"
                min={draft?.fromDate || undefined}
                {...bind("toDate")}
              />
            </div>
            {dateError && (
              <p role="alert" className="v2-field-error">
                Ngày bắt đầu không được lớn hơn ngày kết thúc.
              </p>
            )}
          </FilterPanel>
          {active > 0 && (
            <Button variant="ghost" onClick={() => change(blank)}>
              Xóa bộ lọc
            </Button>
          )}
        </TableHeader>
        {queue.error && (
          <p className="directory-note" role="alert">
            Không tải được thông tin ca khám.{" "}
            <button onClick={queue.retry}>Thử lại</button>
          </p>
        )}
        <LoadState {...state} loading={loading}>
          {!items.length ? (
            <div className="p-5">
              {searching
                ? "Không tìm thấy bệnh nhân phù hợp."
                : "Chưa có bệnh nhân."}{" "}
              {searching && (
                <Button
                  variant="ghost"
                  onClick={() => change({ ...blank, q: "" })}
                >
                  Xóa tìm kiếm và bộ lọc
                </Button>
              )}
            </div>
          ) : (
            <div className="base-table-container">
              <table className="base-table min-w-[1040px]" aria-label="Danh sách bệnh nhân">
                <thead>
                  <tr>
                    {[
                      "Mã BN",
                      "Bệnh nhân",
                      "Giới tính",
                      "Năm sinh",
                      "Điện thoại",
                      "Hồ sơ gần nhất",
                      "Ngày tạo",
                      "Thể bệnh",
                      "Trạng thái",
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                    <th className="sticky-action-col">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => {
                    const r = recent.get(String(p.user_id));
                    const date = r?.created_at && new Date(r.created_at);
                    return (
                      <tr key={p.user_id}>
                        <td
                          data-caption="Mã BN"
                          className="base-mono font-semibold text-[var(--dm-accent)]"
                        >
                          BN-{p.user_id}
                        </td>
                        <td className="mr-person-cell">
                          <div className="mr-person">
                            <span aria-hidden>
                              <Avatar size="md" name={p.full_name} />
                            </span>
                            <TruncatedText text={p.full_name} maxWidthClass="max-w-[200px]" />
                          </div>
                        </td>
                        <td data-caption="Giới tính">
                          {genders[normalize(p.gender)] || "—"}
                        </td>
                        <td data-caption="Năm sinh">
                          {p.year_of_birth || "—"}
                        </td>
                        <td data-caption="Điện thoại">{p.phone || "—"}</td>
                        <td data-caption="Hồ sơ gần nhất">
                          {r ? r.record_code : "—"}
                        </td>
                        <td data-caption="Ngày tạo">
                          {date && Number.isFinite(+date) ? (
                            <Tooltip content={date.toLocaleString("vi-VN")}>
                              <span>{date.toLocaleDateString("vi-VN")}</span>
                            </Tooltip>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td data-caption="Thể bệnh">
                          {r?.clinical_type ? (() => {
                            const meta = getClinicalTypeMeta(r.clinical_type);
                            return (
                              <Tooltip content={meta.label}>
                                <span>{meta.shortLabel}</span>
                              </Tooltip>
                            );
                          })() : (
                            "—"
                          )}
                        </td>
                        <td data-caption="Trạng thái">
                          {r?.status ? (
                            <StatusBadge
                              {...getMedicalRecordStatusMeta(r.status, { doctor: true })}
                              dot
                            />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="sticky-action-col">
                          <RecordDetailAction
                            label="Hồ sơ bệnh nhân"
                            code={p.full_name}
                            to={withSource("/doctor/patients/" + p.user_id)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            currentPage={page}
            pageSize={limit}
            totalItems={total}
            onPageChange={setPage}
            onPageSizeChange={setLimit}
          />
        </LoadState>
      </section>
    </div>
  );
}
