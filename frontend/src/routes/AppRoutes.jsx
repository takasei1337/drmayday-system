import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

// Eager auth entry
import AuthLayout from "../layouts/AuthLayout";
import LoginPage from "../pages/auth/LoginPage";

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
const UserManagement = lazy(() => import("../pages/admin/UserManagement"));
const TopologyManagement = lazy(() => import("../pages/admin/TopologyManagement"));
const FormBuilder = lazy(() => import("../pages/admin/FormBuilder"));

// Lazy Doctor Pages
const DoctorQueue = lazy(() => import("../pages/doctor/DoctorQueue"));
const DoctorNotifications = lazy(() => import("../pages/doctor/DoctorNotifications"));
const DoctorPrescription = lazy(() => import("../pages/doctor/DoctorPrescription"));
const DoctorLesionReview = lazy(() => import("../pages/doctor/DoctorLesionReview"));
const DoctorLabRequests = lazy(() => import("../pages/doctor/DoctorLabRequests"));

// Lazy Patient Pages
const PatientDashboard = lazy(() => import("../pages/patient/PatientDashboard"));
const PatientNotifications = lazy(() => import("../pages/patient/PatientNotifications"));
const Uas7Tracker = lazy(() => import("../pages/patient/Uas7Tracker"));
const ScreeningForm = lazy(() => import("../pages/patient/ScreeningForm"));
const LesionTracker = lazy(() => import("../pages/patient/LesionTracker"));
const PatientProfile = lazy(() => import("../pages/patient/PatientProfile"));

function PageLoader() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center">
      <div className="h-6 w-6 rounded-full border-2 border-[var(--base-brand-navy)] border-t-transparent animate-spin" />
    </div>
  );
}

function getStoredRole() {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return null;
    const u = JSON.parse(raw);
    if (u.role) return u.role;
    const rid = Number(u.role_id);
    if (u.role_name === "admin" || rid === 1) return "admin";
    if (u.role_name === "bac_si" || u.role_name === "dieu_duong" || rid === 2 || rid === 3) return "doctor";
    return "patient";
  } catch {
    return null;
  }
}

function ProtectedRoute({ allowedRoles, children }) {
  const token = localStorage.getItem("token");
  const role = getStoredRole();
  if (!token || !role) {
    return <Navigate to="/login" replace />;
  }
  if (allowedRoles && !allowedRoles.includes(role)) {
    const fallback = role === "admin" ? "/admin" : role === "doctor" ? "/doctor" : "/patient";
    return <Navigate to={fallback} replace />;
  }
  return children;
}

export default function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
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
        <Route path="notifications" element={<AdminNotifications />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="topology" element={<TopologyManagement />} />
        <Route path="form-builder" element={<FormBuilder />} />
      </Route>

      {/* Doctor Module Routes (Đầu việc 3) */}
      <Route
        path="/doctor"
        element={
          <ProtectedRoute allowedRoles={["doctor", "admin"]}>
            <DoctorLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DoctorQueue />} />
        <Route path="notifications" element={<DoctorNotifications />} />
        <Route path="prescriptions" element={<DoctorPrescription />} />
        <Route path="lesions" element={<DoctorLesionReview />} />
        <Route path="lesion-review" element={<Navigate to="/doctor/lesions" replace />} />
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
        <Route path="uas7" element={<Uas7Tracker />} />
        <Route path="diary" element={<Navigate to="/patient/uas7" replace />} />
        <Route path="lesions" element={<LesionTracker />} />
        <Route path="profile" element={<PatientProfile />} />
      </Route>

      {/* 404 Not Found */}
      <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
