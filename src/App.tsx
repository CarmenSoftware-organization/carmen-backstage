import React, { Suspense, lazy } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./hooks/useDarkMode";
import { I18nProvider } from "./hooks/useI18n";
import PrivateRoute from "./components/PrivateRoute";
import { FeatureFlagProvider } from "./context/FeatureFlagContext";
import { ExpiryThresholdProvider } from "./context/ExpiryThresholdContext";
import AuthedRoute from "./components/AuthedRoute";
import ClusterAdminRoute from "./components/ClusterAdminRoute";
import { TooltipProvider } from "./components/ui/tooltip";
import { Toaster } from "sonner";
import { KeyboardShortcutsHelp } from "./components/KeyboardShortcuts";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import AuthCallback from "./pages/AuthCallback";
import Forbidden from "./pages/Forbidden";
import NotFound from "./pages/NotFound";
import { pluginRedirects, pluginRoutes } from "./plugins/registry";
import type { PluginRoute } from "./plugins/types";
import "./App.css";

const Dashboard = lazy(() => import("./pages/Dashboard"));
// หน้าเดียวสอง tab แต่ยังสองเส้นทาง — ด่านสิทธิ์/flag ของแต่ละ tab จึงยังเป็นของ route ตัวเอง
const Profile = lazy(() => import("./pages/Profile"));
const Changelog = lazy(() => import("./pages/Changelog"));
const FeatureFlagManagement = lazy(() => import("./pages/FeatureFlagManagement"));
const PluginManagement = lazy(() => import("./pages/PluginManagement"));

const RouteLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <div className="h-8 w-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
  </div>
);

function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppContent />
      </I18nProvider>
    </ThemeProvider>
  );
}

function AppContent() {
  return (
    <AuthProvider>
      <FeatureFlagProvider>
        {/* ต้องอยู่ข้างใน AuthProvider — context อ่าน useAuth() และ endpoint ต้องมี token
            Must sit inside AuthProvider: the context reads useAuth() and the endpoint needs a token */}
        <ExpiryThresholdProvider>
        <TooltipProvider>
        <Router>
        <div className="App">
          <Suspense fallback={<RouteLoader />}>
            <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/login/callback" element={<AuthCallback />} />
            <Route path="/changelog" element={<Changelog />} />
            <Route
              path="/dashboard"
              element={
                <PrivateRoute>
                  <Dashboard />
                </PrivateRoute>
              }
            />
            {/* ลิงก์และบุ๊กมาร์กเก่าต้องไม่ตาย — `/subscriptions/:id/edit` แปลงเป็นปลายทางใหม่ที่มี id เดิม */}
            {/* ชื่อเดิมก่อนผูกกับใบขอซื้อ — บุ๊กมาร์กเก่าต้องไม่ตาย */}
            <Route
              path="/backstage/features"
              element={
                <PrivateRoute requiredPermission="feature_flag.manage">
                  <FeatureFlagManagement />
                </PrivateRoute>
              }
            />
            <Route
              path="/backstage/plugins"
              element={
                <PrivateRoute requireSuperAdmin>
                  <PluginManagement />
                </PrivateRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <PrivateRoute>
                  <Profile />
                </PrivateRoute>
              }
            />
            <Route
              path="/403"
              element={
                <PrivateRoute>
                  <Forbidden />
                </PrivateRoute>
              }
            />
            {/* Console เดิมชื่อ Platform — path เก่า /platform/* (บุ๊กมาร์ก, e2e) ส่งต่อไป /backstage/* */}
            <Route path="/platform/*" element={<LegacyPlatformRedirect />} />
            {/* เส้นทางจาก plugin ที่ติดตั้ง (src/plugins/registry.ts) · Routes contributed by installed plugins */}
            {pluginRedirects().map(({ from, to }) => (
              <Route key={from} path={from} element={<Navigate to={to} replace />} />
            ))}
            {pluginRoutes().map((route) => (
              <Route key={route.path} path={route.path} element={renderPluginRoute(route)} />
            ))}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
          <Toaster position="top-center" richColors toastOptions={{ className: 'text-sm', duration: 4000 }} />
          <KeyboardShortcutsHelp />
        </div>
        </Router>
        </TooltipProvider>
        </ExpiryThresholdProvider>
      </FeatureFlagProvider>
    </AuthProvider>
  );
}

/** เปลี่ยนชื่อ prefix /platform → /backstage (และ segment user-platform → user-backstage) พร้อมคง query/hash */
const LegacyPlatformRedirect: React.FC = () => {
  const { pathname, search, hash } = useLocation();
  const next = pathname.replace(/^\/platform(?=\/|$)/, "/backstage").replace(/\/user-platform(?=\/|$)/, "/user-backstage");
  return <Navigate to={`${next}${search}${hash}`} replace />;
};

/** ห่อ route ของ plugin ด้วยตัวคุมทางเข้าที่ manifest เลือก · Wrap a plugin route in the guard its manifest names */
function renderPluginRoute({ component: Page, props, guard = "private", requiredPermission, widePermission, requireSuperAdmin, feature }: PluginRoute) {
  const page = <Page {...props} />;
  switch (guard) {
    case "public":
      return page;
    case "authed":
      return <AuthedRoute>{page}</AuthedRoute>;
    case "clusterAdmin":
      return <ClusterAdminRoute feature={feature}>{page}</ClusterAdminRoute>;
    default:
      return (
        <PrivateRoute
          requiredPermission={requiredPermission}
          widePermission={widePermission}
          requireSuperAdmin={requireSuperAdmin}
          feature={feature}
        >
          {page}
        </PrivateRoute>
      );
  }
}

export default App;
