import { useState, useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import Home from "./pages/Home";
import Dashboard from "./pages/Dashboard";
import InviteJoin from "./pages/InviteJoin";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import { isAuthenticated } from "./utils/auth";

function ProtectedRoute({ isAuth, children }) {
  const location = useLocation();
  if (!isAuth) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" state={{ from }} replace />;
  }
  return children;
}

function AuthOnlyRoute({ isAuth, children }) {
  const location = useLocation();
  if (isAuth) {
    const target = location.state?.from || "/dashboard";
    return <Navigate to={target} replace />;
  }
  return children;
}

function App() {
  const [isAuth, setIsAuth] = useState(() => isAuthenticated());

  useEffect(() => {
    const syncAuth = () => setIsAuth(isAuthenticated());
    window.addEventListener("storage", syncAuth);
    return () => window.removeEventListener("storage", syncAuth);
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={<Navigate to={isAuth ? "/dashboard" : "/login"} replace />}
        />
        <Route
          path="/login"
          element={
            <AuthOnlyRoute isAuth={isAuth}>
              <Login onAuthChange={setIsAuth} />
            </AuthOnlyRoute>
          }
        />
        <Route
          path="/signup"
          element={
            <AuthOnlyRoute isAuth={isAuth}>
              <Signup />
            </AuthOnlyRoute>
          }
        />
        <Route
          path="/home"
          element={
            <ProtectedRoute isAuth={isAuth}>
              <Home onLogout={() => setIsAuth(false)} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute isAuth={isAuth}>
              <Dashboard onLogout={() => setIsAuth(false)} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/invite/:code"
          element={
            <ProtectedRoute isAuth={isAuth}>
              <InviteJoin />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
