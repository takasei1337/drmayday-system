import assert from "node:assert/strict";
import test from "node:test";
import { homeRecord, patientDestination } from "../src/pages/patient/patientNavigation.js";

test("patient notifications target a scoped task or return to record selection", () => {
  for (const [type, query] of Object.entries({
    NHAC_NHAT_KY: "tab=uas7", LESION: "tab=lesions", UCT: "tab=uct",
    LAB: "section=labs", DON_THUOC: "section=prescriptions",
  })) {
    assert.equal(patientDestination({ type, data: { medical_record_id: 1042 } }), "/patient/records/1042?" + query);
    for (const id of ["0", -1, null, undefined, "1/2", "12?tab=uct"]) {
      assert.equal(patientDestination({ type, data: { medical_record_id: id } }), "/patient/records");
    }
  }
});

test("patient has to choose between two eligible records", () => {
  const active = { status: "in_progress", clinical_type: "chronic", medical_record_id: 11 };
  assert.equal(homeRecord([{ ...active, clinical_type:"acute" }, active]).record, active);
  assert.deepEqual(homeRecord([active, { ...active, medical_record_id: 12 }]), { choose: true });
  assert.equal(homeRecord([]).record, undefined);
});
