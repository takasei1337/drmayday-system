import { useNavigate } from "react-router-dom";
import { Eye } from "lucide-react";
import { TableActionMenu } from "../ui";
import "./recordDetailAction.css";

export default function RecordDetailAction({
  code,
  to,
  onClick,
  label = "Xem chi tiết",
  items = [],
  title,
}) {
  const navigate = useNavigate();
  const handlePrimary = to ? () => navigate(to) : onClick;
  if (!items.length) {
    return (
      <span className="record-detail-action">
        <button
          type="button"
          className="record-detail-btn"
          onClick={handlePrimary}
          title={title || (code ? `${label} ${code}` : label)}
          aria-label={title || (code ? `${label} ${code}` : label)}
        >
          <Eye size={16} aria-hidden="true" />
          <span>{label}</span>
        </button>
      </span>
    );
  }
  return (
    <span className="record-detail-action">
      <TableActionMenu
        title={title || (code ? `Thao tác ${code}` : "Thao tác")}
        items={[
          { label, icon: "eye", onClick: handlePrimary },
          { divider: true },
          ...items,
        ]}
      />
    </span>
  );
}
