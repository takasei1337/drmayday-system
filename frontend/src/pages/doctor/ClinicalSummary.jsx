import { Activity, ClipboardCheck, DoorOpen, Stethoscope, TriangleAlert, UserRound } from "lucide-react";
import { Badge, Card } from "../../ds2";
import { getUas7Band } from "../../utils/uas7";

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="clinical-fact">
      <span aria-hidden="true"><Icon size={19} /></span>
      <div>
        <div className="clinical-label">{label}</div>
        <div className="clinical-value">{children}</div>
      </div>
    </div>
  );
}

export function DiagnosisCard({ diagnosis }) {
  return (
    <Card className="clinical-brief" aria-label="Chẩn đoán">
      <Fact icon={Stethoscope} label="Chẩn đoán">
        {diagnosis || "Đang đánh giá"}
      </Fact>
    </Card>
  );
}

export function PrescriptionSummary({ record, age, uct }) {
  const gender = String(record.raw_gender || record.gender || "").toLowerCase();
  const sex = ["female", "nu", "nữ"].includes(gender) ? "Nữ"
    : ["male", "nam"].includes(gender) ? "Nam" : "Chưa rõ giới tính";
  const score = record.uas7_total;
  const band = getUas7Band(score);
  return (
    <Card className="clinical-brief" aria-label="Thông tin trước khi kê đơn">
      <div className="clinical-facts">
        <Fact icon={UserRound} label="Người bệnh">
          <span>{sex}</span>
          <div className="clinical-sub">{age === "—" ? "Chưa rõ tuổi" : `${age} tuổi`}</div>
        </Fact>
        <Fact icon={DoorOpen} label="Phòng khám">{record.room_name || "Chưa phân phòng"}</Fact>
        <Fact icon={Activity} label="Điểm UAS7">
          {score == null || score === "" ? "Chưa ghi nhận" : (
            <span className="clinical-score">
              <span>{score}<small> / 42</small></span>
              {Number.isInteger(Number(score)) && score >= 0 && score <= 42 && (
                <Badge style={{color: band.fg, background: band.bg}}>{band.shortLabel}</Badge>
              )}
            </span>
          )}
        </Fact>
        {uct != null && <Fact icon={ClipboardCheck} label="Điểm UCT">{uct}<small> / 16</small></Fact>}
      </div>
      <div className="clinical-allergy">
        <TriangleAlert size={20} aria-hidden="true" />
        <div>
          <strong>{record.allergies || "Chưa ghi nhận tiền sử dị ứng trên hồ sơ"}</strong>
          <p>Đối chiếu tiền sử dị ứng thuốc và phản vệ với người bệnh trước khi kê đơn.</p>
        </div>
      </div>
    </Card>
  );
}
