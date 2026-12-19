import test from "node:test";
import assert from "node:assert/strict";
import { medicalRecordService } from "../src/services/medicalRecordService.js";

for (const [name, detail, history, expectedPatientId] of [
  ["different patient", { patient_id: 302 }, [], 301],
  ["missing ownership and no matching history", {}, [{ medical_record_id: 1043 }], 301],
  ["missing identity", { patient_id: 301 }, [], null],
]) {
  test("rejects bundle before requesting related records: " + name, async () => {
    const source = {
      getById: async () => ({ medical_record_id: 1042, ...detail }),
      getPatientHistory: async () => history,
      getSummary: () => assert.fail("unexpected summary request"),
    };
    await assert.rejects(medicalRecordService.getFullRecordBundle.call(source, 1042,
      { expectedPatientId }), { status: 403 });
  });
}
