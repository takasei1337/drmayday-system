import { useNavigate } from "react-router-dom";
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
  return (
    <span className="record-detail-action">
      <TableActionMenu
        title={title || (code ? `Thao tác ${code}` : "Thao tác")}
        items={[
          { label, icon: "eye", onClick: to ? () => navigate(to) : onClick },
          ...(items.length ? [{ divider: true }, ...items] : []),
        ]}
      />
    </span>
  );
}
