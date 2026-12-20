const MEDICAL_RECORD_STATUS_META = {
  completed: { variant: "completed", label: "Hoàn thành" },
  HOAN_THANH: { variant: "completed", label: "Hoàn thành" },
  in_progress: {
    variant: "in_progress",
    label: "Đang điều trị",
    doctorLabel: "Đang phụ trách",
  },
  DANG_KHAM: {
    variant: "in_progress",
    label: "Đang điều trị",
    doctorLabel: "Đang phụ trách",
  },
  draft: { variant: "inactive", label: "Bản nháp" },
  NHAP: { variant: "inactive", label: "Bản nháp" },
  cancelled: { variant: "cancelled", label: "Đã hủy" },
  HUY: { variant: "cancelled", label: "Đã hủy" },
  pending: { variant: "pending", label: "Chờ tiếp nhận" },
  CHO_KHAM: { variant: "pending", label: "Chờ tiếp nhận" },
};

export function getMedicalRecordStatusMeta(status, options = {}) {
  const entry =
    MEDICAL_RECORD_STATUS_META[status] || MEDICAL_RECORD_STATUS_META.pending;
  const label =
    options?.doctor && entry.doctorLabel ? entry.doctorLabel : entry.label;
  return { variant: entry.variant, label };
}

const CLINICAL_TYPE_META = {
  acute: {
    variant: "warning",
    label: "Mày đay Cấp tính",
    shortLabel: "Cấp tính",
  },
  CAP: {
    variant: "warning",
    label: "Mày đay Cấp tính",
    shortLabel: "Cấp tính",
  },
  CAP_TINH: {
    variant: "warning",
    label: "Mày đay Cấp tính",
    shortLabel: "Cấp tính",
  },
  chronic: {
    variant: "info",
    label: "Mày đay Mạn tính",
    shortLabel: "Mạn tính",
  },
  MAN: { variant: "info", label: "Mày đay Mạn tính", shortLabel: "Mạn tính" },
  MAN_TINH: {
    variant: "info",
    label: "Mày đay Mạn tính",
    shortLabel: "Mạn tính",
  },
  custom: {
    variant: "teal",
    label: "Phiếu khám Tùy chỉnh",
    shortLabel: "Tùy chỉnh",
  },
  TUY_CHINH: {
    variant: "teal",
    label: "Phiếu khám Tùy chỉnh",
    shortLabel: "Tùy chỉnh",
  },
};

export function getClinicalTypeMeta(type) {
  return (
    CLINICAL_TYPE_META[type] || {
      variant: "neutral",
      label: "Chưa rõ thể bệnh",
      shortLabel: "Chưa rõ",
    }
  );
}

const LAB_STATUS_META = {
  CHO_KET_QUA: { variant: "warning", label: "Chờ kết quả" },
  pending: { variant: "warning", label: "Chờ kết quả" },
  MOT_PHAN: { variant: "info", label: "Có một phần" },
  partial: { variant: "info", label: "Có một phần" },
  HOAN_THANH: { variant: "completed", label: "Đã có kết quả" },
  completed: { variant: "completed", label: "Đã có kết quả" },
  HUY: { variant: "cancelled", label: "Đã hủy" },
  cancelled: { variant: "cancelled", label: "Đã hủy" },
};

export function getLabStatusMeta(status) {
  return LAB_STATUS_META[status] || LAB_STATUS_META.CHO_KET_QUA;
}
