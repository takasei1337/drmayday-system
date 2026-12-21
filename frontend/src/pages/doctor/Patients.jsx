import { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { UserPlus } from "lucide-react";
import toast from "react-hot-toast";
import {
  readSearchPages,
  filterAndRankEndToEnd,
} from "../../utils/searchUtils";
import {
  evaluatePasswordRules,
  validateVietnamesePhone,
} from "../../utils/validationUtils";
import RecordDetailAction from "../../components/common/RecordDetailAction";
import {
  Avatar,
  ExpandableSearchForm,
  FilterPanel,
  Modal,
  PasswordRequirements,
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
  const navigate = useNavigate();
  const { params, page, limit, change, setPage, setLimit } = useList();
  const query = params.get("q") || "";
  const [keyword, setKeyword] = useState(query);
  const [draft, setDraft] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState({
    full_name: "",
    phone: "",
    year_of_birth: "",
    gender: "female",
    password: "",
    clinical_type: "",
  });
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

  const phoneValidation = validateVietnamesePhone(createForm.phone);
  const passwordEval = evaluatePasswordRules(createForm.password);

  async function handleCreatePatient(event) {
    event.preventDefault();
    if (creating) return;
    if (!createForm.full_name.trim()) {
      toast.error("Vui lòng nhập họ và tên bệnh nhân.");
      return;
    }
    if (!phoneValidation.isValid) {
      toast.error(phoneValidation.message || "Số điện thoại không hợp lệ.");
      return;
    }
    if (!passwordEval.isValid) {
      toast.error("Mật khẩu khởi tạo chưa đáp ứng đủ yêu cầu bảo mật.");
      return;
    }

    setCreating(true);
    try {
      const created = await doctorService.createPatient({
        full_name: createForm.full_name.trim(),
        phone: createForm.phone.trim(),
        year_of_birth: createForm.year_of_birth ? Number(createForm.year_of_birth) : undefined,
        gender: createForm.gender,
        password: createForm.password,
      });
      const newUserId = created?.user_id || created?.id;
      setShowCreateModal(false);
      setCreateForm({
        full_name: "",
        phone: "",
        year_of_birth: "",
        gender: "female",
        password: "",
        clinical_type: "",
      });

      if (newUserId && createForm.clinical_type) {
        const record = await doctorService.openRecord(newUserId, createForm.clinical_type);
        toast.success("Đã tạo bệnh nhân và mở hồ sơ điều trị mới.");
        navigate(withSource(`/doctor/overview?recordId=${record.medical_record_id}`));
        return;
      }

      toast.success("Đã tạo tài khoản bệnh nhân mới.");
      if (newUserId) {
        navigate(withSource(`/doctor/patients/${newUserId}`));
      } else {
        state.retry();
      }
    } catch (error) {
      toast.error(error?.message || "Không thể tạo hồ sơ bệnh nhân mới.");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mr-list doctor-directory space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>Bệnh nhân</h1>
        <Button
          variant="primary"
          size="sm"
          leadingIcon={<UserPlus size={16} />}
          onClick={() => setShowCreateModal(true)}
        >
          Tạo bệnh nhân mới
        </Button>
      </div>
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

      <Modal
        open={showCreateModal}
        onClose={() => !creating && setShowCreateModal(false)}
        title="Tạo hồ sơ bệnh nhân mới"
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={creating}
              onClick={() => setShowCreateModal(false)}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              form="doctor-create-patient-form"
              variant="primary"
              size="sm"
              loading={creating}
              disabled={creating}
            >
              {createForm.clinical_type ? "Tạo bệnh nhân & mở hồ sơ" : "Tạo bệnh nhân"}
            </Button>
          </>
        }
      >
        <form
          id="doctor-create-patient-form"
          onSubmit={handleCreatePatient}
          className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start"
        >
          <div className="space-y-3">
            <Input
              label="Họ và tên"
              required
              placeholder="VD: Nguyễn Văn A"
              value={createForm.full_name}
              onChange={(e) => setCreateForm((p) => ({ ...p, full_name: e.target.value }))}
            />
            <Input
              label="Số điện thoại"
              type="tel"
              required
              placeholder="09xxxxxxxx"
              value={createForm.phone}
              onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))}
              error={createForm.phone.trim() && !phoneValidation.isValid ? phoneValidation.message : ""}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Năm sinh"
                type="number"
                required
                min={1900}
                max={thisYear}
                placeholder="1995"
                value={createForm.year_of_birth}
                onChange={(e) => setCreateForm((p) => ({ ...p, year_of_birth: e.target.value }))}
              />
              <Select
                label="Giới tính"
                required
                value={createForm.gender}
                onChange={(e) => setCreateForm((p) => ({ ...p, gender: e.target.value }))}
                options={[
                  { value: "female", label: "Nữ" },
                  { value: "male", label: "Nam" },
                ]}
              />
            </div>
            <Input
              label="Mật khẩu khởi tạo"
              type="password"
              required
              placeholder="Nhập mật khẩu đạt chuẩn..."
              value={createForm.password}
              onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
            />
            <Select
              label="Mở hồ sơ điều trị ngay (tùy chọn)"
              value={createForm.clinical_type}
              onChange={(e) => setCreateForm((p) => ({ ...p, clinical_type: e.target.value }))}
              options={[
                { value: "", label: "Chỉ tạo tài khoản bệnh nhân" },
                { value: "CAP", label: "Mày đay cấp tính (CAP)" },
                { value: "MAN", label: "Mày đay mạn tính (MAN)" },
              ]}
            />
          </div>

          <div className="space-y-3">
            <PasswordRequirements password={createForm.password} />
            <p className="text-xs text-[var(--v2-muted)] leading-relaxed">
              Nếu chọn thể bệnh ngay tại đây, hệ thống sẽ tự động tạo bệnh án đầu tiên và chuyển sang màn hình khám bệnh.
            </p>
          </div>
        </form>
      </Modal>
    </div>
  );
}
