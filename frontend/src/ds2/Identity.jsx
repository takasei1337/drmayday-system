import { Building2, Headset } from "lucide-react";
export function Identity() {
  return (
    <>
      <svg aria-hidden="true" width="36" height="36" viewBox="0 0 40 40">
        <path
          fill="#009990"
          d="M20 37C14 30 1 24 1 13A10 10 0 0119 7l1 2 1-2A10 10 0 0139 13c0 11-13 17-19 24Z"
        />
        <path
          d="M20 37C14 30 1 24 1 13A10 10 0 0119 7c-6 10-3 21 1 30Z"
          fill="#006873"
        />
        <path
          stroke="white"
          strokeWidth="4.5"
          strokeLinecap="round"
          d="M20 12v13m-6.5-6.5h13"
        />
      </svg>
      <span>
        DrMay<span>Day</span>
      </span>
    </>
  );
}
export function Facility() {
  return (
    <div className="studio-facility">
      <Building2 size={19} /> Bệnh viện Da liễu Trung ương
    </div>
  );
}
export function Support() {
  return (
    <a className="studio-support" href="tel:19006951">
      <Headset size={22} />
      Hỗ trợ y tế<strong>1900 6951</strong>
      <svg aria-hidden="true" viewBox="0 0 200 52" preserveAspectRatio="none">
        <path fill="#c6efea" d="M0 27Q55 -8 115 27T220 0V60H0Z" />
        <path fill="#a3e2db" d="M0 37Q50 60 125 25T220 14V60H0Z" />
        <path
          fill="none"
          stroke="#369d96"
          strokeWidth="1.7"
          strokeLinejoin="round"
          d="M0 31h46l6-6 6 6h17l8-22 9 35 8-23 6 10h94"
        />
      </svg>
    </a>
  );
}
