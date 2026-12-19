import { currentRecord } from "../../utils/tracking.js";

export function diaryAvailable(record) {
  return record?.status === "in_progress" &&
    !["acute", "CAP", "CAP_TINH"].includes(record.clinical_type || record.loai_benh_an);
}

export function homeRecord(records) {
  const active = records.filter(diaryAvailable);
  if (active.length > 1) return { choose: true };
  return { record: active[0] || currentRecord(records) };
}

export function patientDestination(notification) {
  const type = String(notification.type || "").toUpperCase();
  const id = notification.data?.medical_record_id ?? notification.medical_record_id;
  if (!/^[1-9]\d*$/.test(String(id)) || !Number.isSafeInteger(Number(id))) return "/patient/records";
  const route = "/patient/records/" + id;
  if (["UAS7", "AAS7", "NHAC_NHAT_KY"].includes(type)) return route + "?tab=uas7";
  if (["LESION", "LESION_PHOTO", "ANH_TON_THUONG"].includes(type)) return route + "?tab=lesions";
  if (type === "UCT") return route + "?tab=uct";
  if (["PRESCRIPTION", "DON_THUOC"].includes(type)) return route + "?section=prescriptions";
  if (["LAB", "KET_QUA_CAN_LAM_SANG"].includes(type)) return route + "?section=labs";
  return route;
}
