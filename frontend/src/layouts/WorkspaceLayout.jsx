import { usePagePosition } from "../hooks/usePagePosition";
import { useNavigationMenu } from "../hooks/useNavigationMenu";
import { Fragment, useState, useRef, useEffect } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useNavigate,
  useLocation,
} from "react-router-dom";
import toast from "react-hot-toast";
import {
  medicalRecordService,
  authService,
  getStoredUser,
  notificationService,
} from "../services";
import { returnPath } from "../utils/navigation";
import {
  Bell,
  Building2,
  ChevronDown,
  ClipboardList,
  Files,
  FolderHeart,
  HeartPulse,
  House,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Phone,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import "./workspace.css";
import { Identity, Support, Facility } from "../ds2/Identity";

import { ChangePasswordModal } from "../components/ui";

export default function WorkspaceLayout({ role }) {
  const patient = role === "patient";
  const doctor = role === "doctor";
  const roleName = patient ? "Bệnh nhân" : doctor ? "Bác sĩ" : "Quản trị";
  const [pending, setPending] = useState(0);
  const navigate = useNavigate();
  const location = useLocation();
  const currentUser = getStoredUser();
  const [, refreshAccount] = useState(0);

  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [changePwdOpen, setChangePwdOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-density",
      patient ? "patient" : "clinician",
    );
    return () => document.documentElement.removeAttribute("data-density");
  }, [patient]);

  usePagePosition();
  const menu = useNavigationMenu(mobileMenuOpen, setMobileMenuOpen);
  const userDropdownRef = useRef(null);

  const handleLogout = async () => {
    await authService.logout();
    sessionStorage.clear();
    toast.success("Đã đăng xuất");
    navigate("/login");
  };

  useEffect(() => {
    let cancelled = false;
    if (doctor) {
      medicalRecordService
        .listRecords({ status: "pending", limit: 1 }, { silent: true })
        .then((data) => {
          if (!cancelled) setPending(data.total);
        })
        .catch(() => {});
    }
    const syncNotifs = () => {
      notificationService
        .list({ limit: 1 }, { silent: true })
        .then(({ unread_count }) => {
          if (cancelled) return;
          setUnreadCount(unread_count);
        })
        .catch(() => {});
    };

    syncNotifs();
    window.addEventListener("notifications:updated", syncNotifs);
    return () => {
      cancelled = true;
      window.removeEventListener("notifications:updated", syncNotifs);
    };
  }, [location.pathname, doctor, patient]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        userDropdownRef.current &&
        !userDropdownRef.current.contains(event.target)
      ) {
        setUserDropdownOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        if (userDropdownRef.current?.contains(document.activeElement))
          userDropdownRef.current.querySelector("button")?.focus();
        setUserDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    setUserDropdownOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const params = new URLSearchParams(location.search);
  const home = "/" + role;
  const name = currentUser.full_name || roleName;
  const initials = name
    .split(/\s+/)
    .slice(-2)
    .map((word) => word[0])
    .join("");
  const links = patient
    ? [
        ["", "Trang chủ", House],
        ["/records", "Hồ sơ khám", FolderHeart],
        ["/profile", "Thông tin cá nhân", UserRound],
      ]
    : doctor
      ? [
          ["", "Ca khám", ClipboardList, pending],
          ["/patients", "Bệnh nhân", UsersRound],
          ["/profile", "Thông tin cá nhân", UserRound],
        ]
      : [
          ["", "Tổng quan", LayoutDashboard],
          ["/records", "Bệnh án", FolderHeart],
          ["/users", "Người dùng", UsersRound],
          ["/topology", "Cơ sở y tế", Building2],
          ["/form-builder", "Biểu mẫu", Files],
          ["/profile", "Thông tin cá nhân", UserRound],
        ];
  const detail =
    doctor &&
    /^\/doctor\/(overview|history|prescriptions|lab-requests|lesions)$/.test(
      location.pathname,
    );
  const source = params.get("from")?.startsWith("/doctor/patients")
    ? "/patients"
    : "";
  const [, , section, id, unitId] = location.pathname.split("/");
  const recordId = params.get("recordId");
  const parent = detail ? home : home + "/" + section;
  const back = returnPath(params.get("from"), role, parent);
  const backPath = back.split(/[?#]/)[0];
  const fromLabel = backPath.endsWith("/notifications")
    ? "Thông báo"
    : links.find(([path]) => home + path === backPath)?.[1] ||
      (backPath.startsWith("/doctor/patients/")
        ? "Hồ sơ bệnh nhân"
        : "Quay lại");
  const current =
    detail && recordId
      ? "HS-" + recordId
      : section === "records" && id
        ? "HS-" + id
        : section === "topology" && unitId
          ? ({ branches: "Cơ sở", departments: "Khoa", rooms: "Phòng khám" }[
              id
            ] || "Đơn vị") +
            " " +
            unitId
          : section === "users" && id
            ? "Chi tiết người dùng"
            : section === "patients" && id
              ? "Hồ sơ bệnh nhân"
              : section === "screening"
                ? params.get("mode") === "new"
                  ? "Tạo hồ sơ"
                  : "Khảo sát"
                : null;
  const crumb = current && (
    <nav className="dm-crumb" aria-label="Đường dẫn">
      <Link
        to={
          section === "screening" && !params.has("from")
            ? home + "/records"
            : back
        }
      >
        {section === "screening" && !params.has("from")
          ? "Hồ sơ khám"
          : fromLabel}
      </Link>
      <span aria-hidden="true">/</span>
      <strong aria-current="page">{current}</strong>
    </nav>
  );
  const nav = links.map(([path, label, Icon, count]) => (
    <Fragment key={path}>
      {role === "admin" &&
        (path === "/records" || path === "/topology" || path === "/profile") && (
          <span className="dm-group">
            {path === "/records"
              ? "Quản lý"
              : path === "/topology"
                ? "Cấu hình"
                : "Tài khoản"}
          </span>
        )}
      <NavLink
        key={path}
        to={home + path}
        end={!path}
        aria-current="page"
        className={({ isActive }) =>
          "dm-nav-link" +
          (isActive || (detail && source === path) ? " selected" : "")
        }
      >
        <Icon size={20} aria-hidden="true" />
        <span>
          {path === "/profile" ? (
            <>
              <span className="dm-wide">Thông tin </span>
              <span className="dm-personal">cá nhân</span>
            </>
          ) : (
            label
          )}
        </span>
        {count > 0 && <small>{count}</small>}
      </NavLink>
    </Fragment>
  ));
  const outletKey = patient
    ? location.pathname + (params.get("mode") || "")
    : doctor
      ? params.get("recordId")
      : undefined;
  return (
    <div className={"dm-shell dm-" + role}>
      <a href="#main-content" className="dm-skip">
        Bỏ qua đến nội dung chính
      </a>
      {mobileMenuOpen && (
        <div
          className="dm-overlay"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        ref={menu.panel}
        id="navigation-panel"
        className={"dm-sidebar" + (mobileMenuOpen ? " open" : "")}
        onClick={(e) => {
          if (e.target.closest("a")) setMobileMenuOpen(false);
        }}
        role={mobileMenuOpen ? "dialog" : undefined}
        aria-modal={mobileMenuOpen || undefined}
        aria-label="Điều hướng"
      >
        <div className="dm-side-head">
          <Link className="dm-brand" to={home}>
            <Identity />
          </Link>
          <button
            className="dm-mobile dm-icon"
            aria-label="Đóng menu"
            onClick={() => setMobileMenuOpen(false)}
          >
            <X />
          </button>
        </div>
        <nav aria-label="Điều hướng chính">{nav}</nav>
        <div className="dm-foot">
          <Support />
        </div>
      </aside>
      <div className="dm-stage" inert={mobileMenuOpen}>
        <header className="dm-bar">
          <div className="dm-bar-inner">
            {role === "admin" && (
              <button
                ref={menu.toggle}
                className="dm-mobile dm-icon"
                aria-label="Mở menu"
                aria-controls="navigation-panel"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu size={22} />
              </button>
            )}
            <div className="dm-wide">{crumb || <Facility />}</div>
            <Link to={home} className="dm-mobile dm-wordmark">
              <Identity />
            </Link>
            {patient && (
              <Link
                className="dm-urgent"
                to="/emergency-triage"
                aria-label="Sàng lọc 115 · Sàng lọc phản vệ"
              >
                <HeartPulse size={18} />
                <span>Sàng lọc</span> 115
              </Link>
            )}
            <NavLink
              to={home + "/notifications"}
              className="dm-icon dm-bell"
              aria-label={"Thông báo, " + unreadCount + " chưa đọc"}
            >
              <Bell size={21} aria-hidden="true" />
              {unreadCount > 0 && (
                <small>{unreadCount > 99 ? "99+" : unreadCount}</small>
              )}
            </NavLink>
            <div
              ref={userDropdownRef}
              className="dm-account"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  setUserDropdownOpen(false);
              }}
            >
              <button
                className="dm-user"
                aria-expanded={userDropdownOpen}
                onClick={() => setUserDropdownOpen((v) => !v)}
              >
                <span className="sr-only">Tài khoản </span>
                <span className="dm-avatar" aria-hidden="true">
                  {initials}
                </span>
                <span className="dm-identity">
                  {name}
                  <small>{roleName}</small>
                </span>
                <ChevronDown size={16} />
              </button>
              {userDropdownOpen && (
                <div className="dm-pop">
                  <div>
                    {name}
                    <small>{currentUser.phone}</small>
                  </div>
                  {role !== "admin" && (
                    <a className="dm-phone" href="tel:19006951">
                      <Phone />
                      Hỗ trợ 1900 6951
                    </a>
                  )}
                  <button
                    onClick={() => {
                      setUserDropdownOpen(false);
                      setChangePwdOpen(true);
                    }}
                  >
                    <KeyRound />
                    Đổi mật khẩu
                  </button>
                  <button onClick={handleLogout}>
                    <LogOut />
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          <div className="ds-page base-page-stack">
            {crumb && <div className="dm-mobile">{crumb}</div>}
            <Outlet key={outletKey} context={{
              changePassword: () => setChangePwdOpen(true),
              profileSaved: () => refreshAccount(n => n + 1),
            }} />
          </div>
        </main>
        {(patient || doctor) && (
          <nav className="dm-bottom" aria-label="Lối tắt">
            {nav}
          </nav>
        )}
      </div>
      <ChangePasswordModal
        open={changePwdOpen}
        onClose={() => setChangePwdOpen(false)}
      />
    </div>
  );
}
