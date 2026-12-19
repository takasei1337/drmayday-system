import {Loading} from "../ds2/Loading";
import { mapUserRole } from "../services/apiHelpers";
import { getStoredUser } from "../services/apiClient";
import { lazy, Suspense } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";

// Eager auth entry
import AuthLayout from "../layouts/AuthLayout";
import LoginPage from "../pages/auth/LoginPage";

const DesignLibrary = import.meta.env.DEV ? lazy(() => import("../pages/DesignLibrary")) : null;
// Lazy Layouts
const AdminLayout = lazy(() => import("../layouts/AdminLayout"));
const DoctorLayout = lazy(() => import("../layouts/DoctorLayout"));
const PatientLayout = lazy(() => import("../layouts/PatientLayout"));

// Lazy Auth & Public Pages
const RegisterPage = lazy(() => import("../pages/auth/RegisterPage"));
const ForgotPasswordPage = lazy(() => import("../pages/auth/ForgotPasswordPage"));
const NotFound = lazy(() => import("../pages/NotFound"));
const EmergencyTriage = lazy(() => import("../pages/patient/EmergencyTriage"));

// Lazy Admin Pages
const AdminDashboard = lazy(() => import("../pages/admin/AdminDashboard"));
const AdminNotifications = lazy(() => import("../pages/admin/AdminNotifications"));
const DoctorProfile = lazy(() => import("../pages/doctor/DoctorProfile"));
const DoctorNotifications = lazy(() => import("../pages/doctor/DoctorNotifications"));
const PatientNotifications = lazy(() => import("../pages/patient/PatientNotifications"));
const UserManagement = lazy(() => import("../pages/admin/UserManagement"));
const UserDetail = lazy(() => import("../pages/admin/UserDetail"));
const AdminRecords = lazy(() => import("../pages/admin/AdminRecords"));
const AdminRecordDetail = lazy(() => import("../pages/admin/AdminRecordDetail"));
const TopologyManagement = lazy(() => import("../pages/admin/TopologyManagement"));
const TopologyDetail = lazy(() => import("../pages/admin/TopologyDetail"));
const FormBuilder = lazy(() => import("../pages/admin/FormBuilder"));

// Lazy Doctor Pages
const Patients = lazy(() => import("../pages/doctor/Patients"));
const Records = lazy(() => import("../components/common/Records").then(m => ({default:m.Records})));
const Overview = lazy(() => import("../components/common/Records").then(m => ({default:m.DoctorOverview})));
const DoctorQueue = lazy(() => import("../pages/doctor/DoctorQueue"));
const DoctorPrescription = lazy(() => import("../pages/doctor/DoctorPrescription"));
const DoctorLesionReview = lazy(() => import("../pages/doctor/DoctorLesionReview"));
const DoctorLabRequests = lazy(() => import("../pages/doctor/DoctorLabRequests"));

// Lazy Patient Pages
const PatientDashboard = lazy(() => import("../pages/patient/PatientDashboard"));
const Uas7Tracker = lazy(() => import("../pages/patient/Uas7Tracker"));
const ScreeningForm = lazy(() => import("../pages/patient/ScreeningForm"));
const LesionTracker = lazy(() => import("../pages/patient/LesionTracker"));
const PatientProfile = lazy(() => import("../pages/patient/PatientProfile"));
const PatientRecordDetail = lazy(() => import("../pages/patient/PatientRecordDetail"));

function Alias({ to }) {
  const location = useLocation();
  return <Navigate replace to={to + location.search + location.hash} />;
}

function ProtectedRoute({ allowedRoles, children }) {
  const token = localStorage.getItem("token");
  const role = mapUserRole(getStoredUser() || {});
  const location = useLocation();
  if (!token || !role) {
    return <Navigate to={"/login?from=" + encodeURIComponent(location.pathname + location.search + location.hash)} replace />;
  }
  if (allowedRoles && !allowedRoles.includes(role)) {
    const fallback = role === "admin" ? "/admin" : role === "doctor" ? "/doctor" : "/patient";
    return <Navigate to={fallback} replace />;
  }
  const recordId = new URLSearchParams(location.search).get("recordId");
  if (recordId !== null && !/^[1-9]\d*$/.test(recordId)) return <NotFound />;
  if (/^\/(doctor\/patients|patient\/records)\/[^/]+/.test(location.pathname) &&
      !/\/[1-9]\d*\/?$/.test(location.pathname)) return <NotFound />;
  if (["/doctor/overview","/doctor/history"].includes(location.pathname) && !recordId) return <Navigate to="/doctor" replace />;
  return children;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<Loading page />}>
      <Routes>
      {import.meta.env.DEV && <Route path="/design-system" element={<DesignLibrary />} />}
      {/* Root redirect */}
      <Route path="/" element={<Navigate to="/login" replace />} />

      {/* Public Emergency Triage (< 30s Red Alert) */}
      <Route path="/emergency-triage" element={<EmergencyTriage />} />

      {/* Auth Routes */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      {/* Admin Module Routes (Đầu việc 1) */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={["admin"]}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboard />} />
        <Route path="records" element={<AdminRecords />} />
        <Route path="records/:recordId" element={<AdminRecordDetail />} />
        <Route path="notifications" element={<AdminNotifications />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="users/:userId" element={<UserDetail />} />
        <Route path="topology" element={<TopologyManagement />} />
        <Route path="topology/:unitType/:unitId" element={<TopologyDetail />} />
        <Route path="form-builder" element={<FormBuilder />} />
        <Route path="profile" element={<DoctorProfile role="admin" />} />
      </Route>

      {/* Doctor Module Routes (Đầu việc 3) */}
      <Route
        path="/doctor"
        element={
          <ProtectedRoute allowedRoles={["doctor"]}>
            <DoctorLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DoctorQueue />} />
        <Route path="patients" element={<Patients />} />
        <Route path="patients/:patientId" element={<Records />} />
        <Route path="overview" element={<Overview />} />
        <Route path="history" element={<Overview history />} />
        <Route path="profile" element={<DoctorProfile />} />
        <Route path="notifications" element={<DoctorNotifications />} />
        <Route path="prescriptions" element={<DoctorPrescription />} />
        <Route path="lesions" element={<DoctorLesionReview />} />
        <Route path="lesion-review" element={<Alias to="/doctor/lesions" />} />
        <Route path="lab-requests" element={<DoctorLabRequests />} />
      </Route>

      {/* Patient Module Routes (Đầu việc 2) */}
      <Route
        path="/patient"
        element={
          <ProtectedRoute allowedRoles={["patient"]}>
            <PatientLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<PatientDashboard />} />
        <Route path="notifications" element={<PatientNotifications />} />
        <Route path="screening" element={<ScreeningForm />} />
        <Route path="uas7" element={<Alias to="/patient/records" />} />
        <Route path="diary" element={<Alias to="/patient/records" />} />
        <Route path="lesions" element={<Alias to="/patient/records" />} />
        <Route path="profile" element={<PatientProfile />} />
        <Route path="records" element={<Records />} />
        <Route path="records/:id" element={<PatientRecordDetail />} />
      </Route>

      {/* 404 Not Found */}
      <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
