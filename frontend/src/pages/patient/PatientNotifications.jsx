import { patientDestination } from "./patientNavigation";
import Notifications from "../../components/common/Notifications";

function notificationIcon(type) {
  const upper = String(type || "").toUpperCase();
  if (upper === "DON_THUOC" || upper === "PRESCRIPTION" || upper === "VISIT_COMPLETED") {
    return "icon-health";
  }
  if (upper === "NHAC_NHAT_KY" || upper === "UAS7") {
    return "icon-task-square";
  }
  if (upper === "KET_QUA_CAN_LAM_SANG" || upper === "LAB") {
    return "icon-clipboard-text";
  }
  if (upper === "NHAC_TAI_KHAM" || upper === "DOCTOR") {
    return "icon-calendar-tick";
  }
  if (upper === "ALERT") {
    return "icon-danger";
  }
  if (upper === "LESION") {
    return "icon-camera";
  }
  return "icon-notification";
}

export default function PatientNotifications() {
  return <Notifications title="Thông báo" icon={notificationIcon} resolveLink={patientDestination} />;
}
