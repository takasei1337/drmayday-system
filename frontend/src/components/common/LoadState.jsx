import { isForbiddenError, isNotFoundError } from "../../services/apiHelpers";
import { CardSkeleton } from "../ui";

export default function LoadState({ loading, error, retry, children }) {
  if (loading) return <div role="status"><span className="sr-only">Đang tải dữ liệu</span><CardSkeleton /></div>;
  if (!error) return children;
  const message = isForbiddenError(error) ? "Bạn không có quyền xem dữ liệu này."
    : isNotFoundError(error) ? "Không tìm thấy dữ liệu."
    : "Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.";
  return <div role="alert" className="ds-card p-5 space-y-3">
    <p>{message}</p><button className="base-btn base-btn-secondary base-btn-md min-h-[44px] max-w-full !whitespace-normal" onClick={retry}>Thử lại</button>
  </div>;
}
