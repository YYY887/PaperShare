import { Route, Routes, Navigate, useLocation } from "react-router-dom";

import { useAuth } from "@/contexts/AuthContext";

import IndexPage from "@/pages/index";
import LoginPage from "@/pages/login";
import FileDetailPage from "@/pages/file-detail";
import UploadPage from "@/pages/upload";
import DownloadsPage from "@/pages/downloads";
import MatchPage from "@/pages/match";
import ChatPage from "@/pages/chat";
import AgreementPage from "@/pages/agreement";
import ShowPage from "@/pages/show";
import McpAuthPage from "@/pages/mcp-auth";
import AdminPage from "@/pages/admin";
import ProfileIndexPage from "@/pages/profile/index";
import ProfileUploadsPage from "@/pages/profile/uploads";
import ProfileDownloadsPage from "@/pages/profile/downloads";
import ProfilePointsPage from "@/pages/profile/points";
import ProfileRankingPage from "@/pages/profile/ranking";
import ProfileSettingsPage from "@/pages/profile/settings";
import { PageLoader } from "@/components/page-loader";
import { WechatBrowserTip } from "@/components/wechat-browser-tip";
import { AndroidAppTip } from "@/components/android-app-tip";
import { MobileTabBar } from "@/components/mobile-tab-bar";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <PageLoader />
      </div>
    );
  }

  if (!user) {
    return <Navigate replace to="/login" />;
  }

  return <>{children}</>;
}

const HIDE_TABBAR_PREFIXES = ["/login", "/show", "/mcp-auth"];

function App() {
  const location = useLocation();
  const showMobileTabBar = !HIDE_TABBAR_PREFIXES.some((p) =>
    location.pathname.startsWith(p),
  );

  return (
    <>
      <WechatBrowserTip />
      <AndroidAppTip />
      <Routes>
      <Route element={<LoginPage />} path="/login" />
      <Route element={<IndexPage />} path="/" />
      <Route element={<FileDetailPage />} path="/file/:id" />
      <Route element={<DownloadsPage />} path="/downloads" />
      <Route
        element={
          <ProtectedRoute>
            <ChatPage />
          </ProtectedRoute>
        }
        path="/chat"
      />
      <Route element={<AgreementPage />} path="/agreement" />
      <Route element={<ShowPage />} path="/show" />
      <Route element={<McpAuthPage />} path="/mcp-auth" />

      <Route
        element={
          <ProtectedRoute>
            <UploadPage />
          </ProtectedRoute>
        }
        path="/upload"
      />

      <Route
        element={
          <ProtectedRoute>
            <AdminPage />
          </ProtectedRoute>
        }
        path="/check"
      />

      <Route
        element={
          <ProtectedRoute>
            <ProfileIndexPage />
          </ProtectedRoute>
        }
        path="/profile"
      />
      <Route
        element={
          <ProtectedRoute>
            <ProfileUploadsPage />
          </ProtectedRoute>
        }
        path="/profile/uploads"
      />
      <Route
        element={
          <ProtectedRoute>
            <ProfileDownloadsPage />
          </ProtectedRoute>
        }
        path="/profile/downloads"
      />
      <Route
        element={
          <ProtectedRoute>
            <ProfilePointsPage />
          </ProtectedRoute>
        }
        path="/profile/points"
      />
      <Route
        element={
          <ProtectedRoute>
            <ProfileRankingPage />
          </ProtectedRoute>
        }
        path="/profile/ranking"
      />
      <Route
        element={
          <ProtectedRoute>
            <ProfileSettingsPage />
          </ProtectedRoute>
        }
        path="/profile/settings"
      />

      {/* 旧路径兼容 */}
      <Route
        element={<Navigate replace to="/profile/uploads" />}
        path="/my-uploads"
      />
      <Route
        element={<Navigate replace to="/profile/ranking" />}
        path="/ranking"
      />

      <Route
        element={
          <ProtectedRoute>
            <MatchPage />
          </ProtectedRoute>
        }
        path="/match"
      />
    </Routes>
      {showMobileTabBar && <MobileTabBar />}
    </>
  );
}

export default App;
