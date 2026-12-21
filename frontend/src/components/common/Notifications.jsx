import Select from "../ui/Select";
import { LoaderCircle, Trash2, RefreshCw } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";
import { notificationService } from "../../services";
import { useList, useResource } from "../../hooks/useList";
import { withSource } from "../../utils/navigation";
import { NotificationCard, TabBar, ConfirmDialog } from "../ui";
import LoadState from "./LoadState";
import Pagination from "../ui/Pagination";

export default function Notifications({ title, resolveLink, icon }) {
  const { params, page, limit, change, setPage, setLimit } = useList();
  const unread = params.get("unread") === "1";
  const type = params.get("type") || "";
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);
  const state = useResource(
    (signal) =>
      notificationService.list(
        { page, limit, unread_only: unread, type: type || undefined },
        { signal, silent: true },
      ),
    [page, limit, unread, type],
    { keepOnRefresh: true },
  );
  const { items = [], total = 0, unread_count = 0 } = state.data || {};

  async function update(action) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      window.dispatchEvent(new Event("notifications:updated"));
      setDeleting(null);
      if (page > 1 && items.length === 1) setPage(page - 1);
      else state.retry();
    } catch (error) {
      toast.error(error.message || "Không cập nhật được thông báo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="v2-stack v2-inbox">
      <div className="base-hero">
        <div className="base-hero-content">
          <h1 className="base-hero-title">{title}</h1>
          {state.data && (
            <span className="inbox-count">{unread_count} chưa đọc</span>
          )}
        </div>
      </div>
      <div className="ds-card overflow-hidden">
        <div className="inbox-tools">
          <TabBar
            tabs={[
              { id: "all", label: "Tất cả" },
              { id: "unread", label: "Chưa đọc" },
            ]}
            activeTab={unread ? "unread" : "all"}
            onChange={(id) => change({ unread: id === "unread" ? "1" : "" })}
          />
          <Select wrapperClassName="inbox-filter"
            aria-label="Loại thông báo"
            value={type}
            onChange={(e) => change({ type: e.target.value })}
          >
            <option value="">Mọi loại thông báo</option>
            {location.pathname.startsWith("/admin/") && (
              <>
                <option value="FORM">Biểu mẫu</option>
                <option value="USER">Người dùng</option>
                <option value="TOPOLOGY">Cơ sở y tế</option>
              </>
            )}
            <option value="ALERT">Cảnh báo lâm sàng</option>
            <option value="HE_THONG">Hệ thống & Hồ sơ</option>
            <option value="NHAC_TAI_KHAM">Nhắc tái khám</option>
            <option value="NHAC_NHAT_KY">Nhật ký UAS7 / UCT</option>
            <option value="LESION">Ảnh tổn thương</option>
            <option value="DON_THUOC">Đơn thuốc</option>
            <option value="KET_QUA_CAN_LAM_SANG">Kết quả xét nghiệm</option>
          </Select>
          <button
            className="base-btn base-btn-secondary base-btn-md min-h-[44px] max-w-full !whitespace-normal"
            disabled={state.loading || state.refreshing || busy}
            onClick={state.retry}
          >
            <RefreshCw size={16} className={state.refreshing ? "v2-spinner" : undefined} aria-hidden="true" />
            {state.refreshing ? "Đang tải…" : "Tải lại"}
          </button>
          <button
            className="base-btn base-btn-primary base-btn-md min-h-[44px] max-w-full !whitespace-normal"
            disabled={busy || state.refreshing || !unread_count}
            onClick={() =>
              update(() => notificationService.markAllAsRead({ silent: true }))
            }
          >
            {busy && <LoaderCircle size={16} className="v2-spinner" aria-hidden="true" />}
            Đánh dấu tất cả đã đọc
          </button>
        </div>
        <LoadState {...state}>
          {!items.length && (
            <p className="p-6">
              {type || unread
                ? "Không có thông báo phù hợp."
                : "Bạn chưa có thông báo."}
              {(type || unread) && (
                <button
                  className="ml-2 underline min-h-10"
                  onClick={() => change({ type: "", unread: "" })}
                >
                  Xóa bộ lọc
                </button>
              )}
            </p>
          )}
          {items.map((n) => (
            <div
              key={n.id}
              className="flex items-center border-t border-[var(--base-border-opaque)]"
            >
              <NotificationCard
                className="min-w-0 flex-1 break-words"
                title={n.title}
                message={n.message || n.body}
                time={new Date(n.created_at).toLocaleString("vi-VN")}
                icon={icon(n.type)}
                unread={!n.is_read}
                to={withSource(resolveLink(n))}
                onClick={() =>
                  !n.is_read &&
                  update(() =>
                    notificationService.markAsRead(n.id, { silent: true }),
                  )
                }
              />
              <button
                className="inbox-delete"
                disabled={busy || state.refreshing}
                aria-label={"Xóa " + n.title}
                onClick={() => setDeleting(n)}
              >
                <Trash2 size={18} aria-hidden="true" />
              </button>
            </div>
          ))}
          <Pagination
            currentPage={page}
            pageSize={limit}
            totalItems={total}
            onPageChange={setPage}
            onPageSizeChange={setLimit}
          />
        </LoadState>
      </div>
      <ConfirmDialog
        open={!!deleting}
        title="Xóa thông báo?"
        message={deleting?.title}
        variant="destructive"
        confirmLabel="Xóa thông báo"
        loading={busy}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          update(() =>
            notificationService.deleteNotification(deleting.id, {
              silent: true,
            }),
          )
        }
      />
    </div>
  );
}
