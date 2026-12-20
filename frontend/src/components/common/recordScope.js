// The patient view has no :patientId route parameter. Never fall back to the
// administrative collection when the signed-in identity is missing.
export async function patientRecordPage(service, userId, { page, limit, status }, config) {
  if (!/^[1-9]\d*$/.test(String(userId))) throw new Error("Thiếu mã tài khoản bệnh nhân.");
  const history = await service.getPatientHistory(userId, config);
  const rows = history.filter(row =>
    (row.patient_id == null || String(row.patient_id) === String(userId)) &&
    (!status || row.status === status)
  );
  return { items: rows.slice((page - 1) * limit, page * limit), total: rows.length };
}

export function belongsToRecord(row, id) {
  const ids = [row.medical_record_id, row.ma_ho_so_man].filter(value => value != null);
  return ids.length > 0 && ids.every(value => String(value) === String(id));
}
