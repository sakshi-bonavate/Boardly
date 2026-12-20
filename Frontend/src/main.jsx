import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import './index.css'
import './styles.css'
import App from './App.jsx'
import  AuthPage from './pages/AuthPage.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Board from './pages/Board.jsx'
import JoinLink from './pages/JoinLink.jsx'
import { AuthProvider, useAuth } from './AuthContext.jsx'


function RequireAuth({ children }) {
  const { token, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div>Checking session...</div>;
  }

  if (!token) {
    const target = `${location.pathname}${location.search || ""}`;
    try { sessionStorage.setItem("boardly_redirect_after_auth", target); } catch { /* ignore */ }
    return <Navigate to="/register" state={{ from: target }} replace />;
  }

  return children;
}


createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/login" element={<AuthPage mode="login" />} /> 
          <Route path="/" element={<RequireAuth><Dashboard /></RequireAuth>} />
          <Route path="/board/:id" element={<RequireAuth><Board /></RequireAuth>} />
          <Route path="/join/:code" element={<RequireAuth><JoinLink /></RequireAuth>} />
          <Route path="/whiteboard" element={<App />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>
)