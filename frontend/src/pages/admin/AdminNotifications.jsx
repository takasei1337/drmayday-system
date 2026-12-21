import Notifications from "../../components/common/Notifications";

function getNotificationIcon(type) {
  switch (type) {
    case "TOPOLOGY":
      return "icon-buildings";
    case "FORM":
      return "icon-document-text";
    case "USER":
      return "icon-profile-2user";
    case "ALERT":
    case "CRITICAL":
    case "BAO_DONG_DO":
      return "icon-danger";
    case "DON_THUOC":
      return "icon-health";
    case "KET_QUA_CAN_LAM_SANG":
      return "icon-clipboard-text";
    case "NHAC_NHAT_KY":
      return "icon-chart-21";
    case "NHAC_TAI_KHAM":
      return "icon-calendar-tick";
    case "HE_THONG":
    default:
      return "icon-setting-2";
  }
}

function resolveNotificationLink(n) {
  const recordId = n.data?.medical_record_id ?? n.data?.ma_ho_so;
  if (recordId) return `/admin/records/${encodeURIComponent(recordId)}`;
  if (n.data?.user_id) return `/admin/users/${encodeURIComponent(n.data.user_id)}`;
  return { FORM: "/admin/form-builder", TOPOLOGY: "/admin/topology", USER: "/admin/users" }[n.type] || "/admin/records";
}

export default function AdminNotifications() {
  return <Notifications title="Thông báo" icon={getNotificationIcon} resolveLink={resolveNotificationLink} />;
}
