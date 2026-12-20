import test from "node:test";
import assert from "node:assert/strict";
import { belongsToRecord, patientRecordPage } from "../src/components/common/recordScope.js";

test("patient record pages use the signed-in history and filter before pagination", async () => {
  const service = {
    async getPatientHistory(id) {
      assert.equal(id, 301);
      return [
        { patient_id: 302, status: "pending" },
        { patient_id: 301, status: "completed" },
        { patient_id: 301, status: "pending", medical_record_id: 1 },
        { patient_id: "301", status: "pending", medical_record_id: 2 },
      ];
    },
  };
  const pagination = { page: 2, limit: 1, status: "pending" };
  const result = await patientRecordPage(service, 301, pagination);
  assert.equal(result.total, 2);
  assert.deepEqual(result.items.map(r => r.medical_record_id), [2]);
  await assert.rejects(patientRecordPage(service, undefined, pagination), /Thiếu mã/);
});

test("tracking entries must identify the active record without conflicting keys", () => {
  assert.equal(belongsToRecord({}, 1042), false);
  assert.equal(belongsToRecord({medical_record_id: 1040}, 1042), false);
  assert.equal(belongsToRecord({medical_record_id: 1042, ma_ho_so_man: 1040}, 1042), false);
  assert.equal(belongsToRecord({ma_ho_so_man: 1042}, "1042"), true);
  assert.equal(belongsToRecord({medical_record_id: "1042"}, 1042), true);
});
