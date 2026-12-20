import test from "node:test";
import assert from "node:assert/strict";
import { pageNumber, returnPath, withSource } from "../src/utils/navigation.js";
import { weekScores, currentRecord } from "../src/utils/tracking.js";
import { mapUserRole } from "../src/services/apiHelpers.js";
import { adminService } from "../src/services/adminService.js";
import { medicalRecordService } from "../src/services/medicalRecordService.js";
import { doctorService } from "../src/services/doctorService.js";
import apiClient from "../src/services/apiClient.js";

test("only supported identities may return to a route in their module", () => {
  assert.equal(mapUserRole({role_id:3,role:"doctor"}),null);
  assert.equal(mapUserRole({role_id:4,role:"admin"}),null);
  assert.equal(mapUserRole({role_id:"4"}),"patient");
  assert.equal(mapUserRole({}),null);
  const from = "/doctor/patients?page=2&q=An&limit=5";
  const url = withSource("/doctor/overview?recordId=33",from);
  assert.equal(returnPath(url,"doctor"),url);
  assert.equal(returnPath(new URL(url,"https://example.test").searchParams.get("from"),"doctor"),from);
  for (const target of [url,"//external.invalid","/admin/../doctor","/admin/bogus","/\\example.test"]) {
    assert.equal(returnPath(target,"admin"),"/admin");
  }
  for (const raw of [0,-1,3.5,"NaN","1e99"]) assert.equal(pageNumber(raw),1);
});

test("weekly scores use calendar days and retain a recorded zero", () => {
  const rows = ["2025-12-26","2025-12-27","2026-01-02","2026-01-03"].map(score_date=>({score_date,daily_score:0}));
  assert.deepEqual(weekScores(rows,new Date(2026,0,2)),rows.slice(1,3));
  const history = [{status:"completed"},{status:"pending"},{status:"in_progress"}];
  assert.equal(currentRecord(history),history[2]);
  assert.equal(currentRecord(history.slice(0,2)),history[1]);
  assert.equal(currentRecord([]),undefined);
});

test("server totals survive a short last page for users, records, forms and patients", async t => {
  t.mock.method(apiClient,"get",async (path,{params})=>{
    assert.equal(params.page,3);
    assert.equal(params.limit,10);
    return {code:1000,data:[{id:21}],...(path.includes("/search")?{total_records:"21"}:{total:"21"})};
  });
  const params = {page:3,limit:10};
  for (const result of await Promise.all([adminService.listUsers(params),adminService.listTemplates(params),
    medicalRecordService.listRecords(params),doctorService.searchPatients(params)])) {
    assert.deepEqual(result,{items:[{id:21}],total:21});
  }
});

test("admin search includes users beyond 100 in the selected role",async t=>{
  const mock = t.mock.method(apiClient,"get",async (path,{params})=>{
    assert.equal(path,"/admin/users");
    assert.equal(params.role_id,4);
    const start=(params.page-1)*params.limit;
    return {code:1000,total:101,data:Array.from({length:Math.min(101-start,params.limit)},(_,i)=>({user_id:start+i+1}))};
  });
  const found = await adminService.usersByRole({role_id:4,page:1,limit:5,search:"An"});
  assert.equal(found.items.at(-1).user_id,101);
  assert.equal(mock.mock.callCount(),2);
});

test("doctor creates a pending record for the verified account, never a different person", async t=>{
  t.mock.method(apiClient,"get",async ()=>({code:1000,data:{ma_benh_nhan:76,ma_tai_khoan:245}}));
  const post=t.mock.method(apiClient,"post",async (url,data)=>{
    assert.equal(url,"/medical_records");
    assert.equal(data.patient_id,245);
    assert.equal(data.status,"pending");
    return {data:{medical_record_id:501}};
  });
  await doctorService.openRecord(76,"MAN");
  await assert.rejects(doctorService.openRecord(77,"MAN"));
  assert.equal(post.mock.callCount(),1);
});

test("mismatched patient contact data never enters a record", async t=>{
  t.mock.method(apiClient,"get",async path=>{
    if(path==="/medical_records/6")return {data:{medical_record_id:6,patient_id:9}};
    if(path==="/patients/9")return {data:{ma_benh_nhan:9,ma_tai_khoan:99,phone:"wrong",full_name:"Other"}};
    return {code:1000,data:[]};
  });
  const result=await doctorService.getHydratedRecordById(6);
  assert.equal(result.phone,"");
  assert.notEqual(result.patient_name,"Other");
});

test("new visit and lab order are separate operations, neither closes the record nor writes a result", async t=>{
  const calls=[];
  t.mock.method(apiClient,"post",async (url,body)=>{
    calls.push([url,body]);
    return {data:{ma_phien_kham:7,id:24}};
  });
  await medicalRecordService.createSession(5);
  await doctorService.createLabOrder(5,{tests:["CRP"]});
  assert.deepEqual(calls,[["/medical_records/5/sessions",{}],["/doctor/medical-records/5/lab-results",{tests:["CRP"]}]]);
});

test("failed or unconfirmed writes cannot be reported as completed", async t=>{
  t.mock.method(apiClient,"post",async ()=>({code:1000,data:{status:"in_progress"}}));
  await assert.rejects(doctorService.completeRecord(3,{}));
  await assert.rejects(doctorService.createPrescription(3,{}));
  await assert.rejects(medicalRecordService.createSession(3));
});

test("queue preserves missing clinical type and a recorded zero", async t => {
  t.mock.method(apiClient, "get", async () => ({ code: 1000, data: [
    { medical_record_id: 1, uas7_total: 0 },
    { medical_record_id: 2, loai_benh_an: "CAP" },
    { medical_record_id: 3, loai_benh_an: "MAN" },
  ] }));
  const rows = await doctorService.getQueue();
  assert.deepEqual(rows.map(row => row.clinical_type), [null, "acute", "chronic"]);
  assert.equal(rows[0].uas7_total, 0);
});

test("an unavailable screening response differs from an empty response", async t => {
  t.mock.method(medicalRecordService, "getById", async () => ({ medical_record_id: 5, patient_id: 1 }));
  t.mock.method(medicalRecordService, "getPatientDetail", async () => null);
  t.mock.method(medicalRecordService, "getSummary", async () => null);
  t.mock.method(medicalRecordService, "getAnswers", async () => { throw new Error("offline"); });
  const record = await doctorService.getHydratedRecordById(5);
  assert.equal(record.answersUnavailable, true);
  assert.deepEqual(record.answers, []);
});
