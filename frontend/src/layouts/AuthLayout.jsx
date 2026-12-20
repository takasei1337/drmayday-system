import { Outlet, useLocation } from "react-router-dom";
import { Identity } from "../ds2/Identity";
import "./auth.css";

export default function AuthLayout() {
  const register = useLocation().pathname === "/register";
  return (
    <main
      id="main-content"
      className={"dm-auth" + (register ? " register" : "")}
    >
      <div className="dm-photo" aria-hidden="true">
        <img alt="" src="/images/clinic/clinic-consultation-01.jpg" />
      </div>
      <section className="dm-access">
        <div className="dm-mark">
          <Identity />
        </div>
        <p>Bệnh viện Da liễu Trung ương</p>
        <Outlet />
      </section>
    </main>
  );
}
