import Notifications from "../../components/common/Notifications";

function getNotificationIcon(type) {
  switch (type) {
    case "ALERT":
    case "CRITICAL":
    case "BAO_DONG_DO":
      return "icon-danger";
    case "UAS7":
    case "NHAC_NHAT_KY":
      return "icon-chart-21";
    case "LAB":
    case "KET_QUA_CAN_LAM_SANG":
      return "icon-clipboard-text";
    case "LESION":
      return "icon-camera";
    case "PRESCRIPTION":
    case "DON_THUOC":
      return "icon-health";
    case "NHAC_TAI_KHAM":
      return "icon-calendar-tick";
    case "HE_THONG":
      return "icon-setting-2";
    default:
      return "icon-clock";
  }
}

function resolveNotificationLink(n) {
  const id = n.data?.medical_record_id ?? n.data?.ma_ho_so;
  if (!id) return "/doctor";
  const type = String(n.type || "").toUpperCase();
  const tab = ["LAB", "KET_QUA_CAN_LAM_SANG"].includes(type) ? "lab-requests"
    : type === "LESION" ? "lesions"
    : ["PRESCRIPTION", "DON_THUOC", "NHAC_TAI_KHAM"].includes(type) ? "history"
    : "overview";
  return "/doctor/" + tab + "?recordId=" + encodeURIComponent(id);
}

export default function DoctorNotifications() {
  return <Notifications title="Thông báo" icon={getNotificationIcon} resolveLink={resolveNotificationLink} />;
}
