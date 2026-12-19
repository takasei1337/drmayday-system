import { filterAndRankEndToEnd } from "../utils/searchUtils";
import { useState } from "react";
import {
  Stethoscope,
  Activity,
  ClipboardList,
  FlaskConical,
  Camera,
  HeartPulse,
  Bell,
  FileHeart,
} from "lucide-react";
import {
  Card,
  Avatar,
  Button,
  Checkbox,
  RadioGroup,
  Switch,
  Input,
  ExpandableSearchForm,
  Textarea,
  Select,
  DatePicker,
  Table,
  TableActionMenu,
  StatusBadge,
  ConfirmDialog,
  TableHeader,
  TableSelectFilter,
  Pagination,
  Alert,
  EmptyState,
  TableSkeleton,
  NotificationCard,
  Tooltip,
  Divider,
} from "../ds2/index";
import "../ds2/gallery.css";

const rows = [
  ["HS-1042", "Nguyễn Thị Mai", "in_progress"],
  ["HS-1043", "Trần Văn Nam", "pending"],
];
export default function Gallery() {
  const [compact, setCompact] = useState(false),
    [query, search] = useState(""),
    [tab, setTab] = useState("all"),
    [page, go] = useState(1),
    [pending, confirm] = useState(null),
    [message, notify] = useState("");
  const filtered = filterAndRankEndToEnd(
    rows.filter(([, , status]) => tab === "all" || tab === status),
    query,
    ([code, name]) => [code, name],
  );
  return (
    <main className="catalog v2-stack" data-compact={compact}>
      <header>
        <div>
          <strong>
            <Stethoscope size={22} /> DrMayDay
          </strong>
          <h1>Thư viện giao diện 2.0</h1>
        </div>
        <Switch label="Khung di động" checked={compact} onChange={setCompact} />
      </header>
      <Card
        title="Nền tảng"
        subtitle="Một hành động chính mỗi bước. Trạng thái luôn có nhãn. Giữ mã hồ sơ khi chuyển tác vụ."
      >
        <div className="v2-color-grid">
          {["accent", "soft", "ink", "muted", "danger", "line"].map((t) => (
            <span key={t}>
              <i style={{ background: "var(--v2-" + t + ")" }} />
              {t}
            </span>
          ))}
        </div>
        <div className="v2-samples">
          {[28, 20, 16, 14, 12].map((n) => (
            <span key={n} style={{ fontSize: n }}>
              Inter {n}
            </span>
          ))}
        </div>
        <div className="v2-samples">
          {[4, 8, 12, 16, 20, 24, 32].map((n) => (
            <span key={n}>
              <i
                style={{
                  display: "inline-block",
                  background: "var(--v2-soft)",
                  width: n,
                  height: n,
                }}
              />{" "}
              {n} px
            </span>
          ))}
        </div>
        <div className="v2-samples">
          {[
            Stethoscope,
            Activity,
            ClipboardList,
            FlaskConical,
            Camera,
            HeartPulse,
            Bell,
            FileHeart,
          ].map((Glyph, i) => (
            <Glyph key={i} size={21} />
          ))}
        </div>
      </Card>
      <Card padding="none">
        <TableHeader title="Tra cứu hồ sơ">
          <ExpandableSearchForm
            historyScope="gallery"
            ariaLabel="Tìm bệnh nhân"
            helperHint="Tìm mã hồ sơ hoặc tên không dấu."
            value={query}
            onChange={search}
            placeholder="Mã hồ sơ hoặc họ tên"
          />
          <TableSelectFilter
            label="Trạng thái hồ sơ"
            value={tab}
            onChange={setTab}
            options={[
              { value: "all", label: "Tất cả" },
              { value: "pending", label: "Chờ tiếp nhận" },
              { value: "in_progress", label: "Đang điều trị" },
            ]}
          />
        </TableHeader>
        <div className="v2-stack">
          {!filtered.length ? (
            <EmptyState
              title="Không tìm thấy hồ sơ"
              action={
                <Button
                  onClick={() => {
                    search("");
                    setTab("all");
                  }}
                >
                  Xóa bộ lọc
                </Button>
              }
            />
          ) : (
            <Table stickyActions minWidth={540}>
              <thead>
                <tr>
                  <th>Mã hồ sơ</th>
                  <th>Bệnh nhân</th>
                  <th>Trạng thái</th>
                  <th aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {filtered.map(([id, name, status]) => (
                  <tr key={id}>
                    <td>{id}</td>
                    <td>
                      <span className="v2-person">
                        <Avatar name={name} size="sm" />
                        {name}
                      </span>
                    </td>
                    <td>
                      <StatusBadge dot variant={status} />
                    </td>
                    <td>
                      <TableActionMenu
                        items={[
                          {
                            label: "Xem hồ sơ",
                            icon: "eye",
                            onClick: () => notify(name + " · " + id),
                          },
                          {
                            label: "Xóa bản mẫu",
                            icon: "trash",
                            variant: "danger",
                            onClick: () => confirm(id),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          {message && <p role="status">{message}</p>}
        </div>
      </Card>
      <Card title="Biểu mẫu">
        <div className="v2-formgrid">
          <Input label="Họ tên" required placeholder="Nhập họ tên" />
          <DatePicker label="Ngày khám" />
          <Select
            label="Thể bệnh"
            options={[
              { value: "acute", label: "Cấp tính" },
              { value: "chronic", label: "Mạn tính" },
            ]}
          />
          <Input
            label="Số điện thoại"
            error="Kiểm tra lại số điện thoại."
            defaultValue="09"
          />
          <Textarea label="Ghi chú" />
          <Checkbox label="Nhắc ghi nhật ký" />
        </div>
        <div className="v2-samples">
          <Button onClick={() => confirm("demo")}>Mở xác nhận</Button>
          <Button variant="secondary" disabled>
            Đã lưu
          </Button>
          <Button loading>Đang lưu</Button>
          <Tooltip content="Thông tin chỉ dùng trong bản xem thử">
            <button>Trợ giúp</button>
          </Tooltip>
        </div>
      </Card>
      <Card title="Phân trang và phản hồi">
        <Pagination
          totalItems={57}
          currentPage={page}
          pageSize={10}
          onPageChange={go}
        />
        <Divider />
        <NotificationCard
          title="Nhật ký hôm nay"
          message="Ghi triệu chứng cho HS-1042."
          unread
          showArrow={false}
        />
        <Alert
          variant="warning"
          title="Chưa đủ 7 ngày"
          message="Còn thiếu dữ liệu hôm nay."
        />
        <TableSkeleton rows={2} cols={3} />
      </Card>
      <ConfirmDialog
        open={!!pending}
        onClose={() => confirm(null)}
        title="Xóa bản mẫu?"
        message={"Thao tác mô phỏng · " + pending}
        confirmLabel="Xác nhận"
        variant="destructive"
        onConfirm={() => {
          notify("Đã thử xác nhận cho " + pending);
          confirm(null);
        }}
      />
    </main>
  );
}
