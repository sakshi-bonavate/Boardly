import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthDoodles from "../components/AuthDoodles";
import { API_BASE_URL, setAuthSession } from "../utils/auth";
import "./Auth.css";

function Login({ onAuthChange }) {
  const [loginInfo, setLoginInfo] = useState({
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget = location.state?.from || "/dashboard";

  const handleChange = (e) => {
    const { name, value } = e.target;
    setLoginInfo((prev) => ({ ...prev, [name]: value }));
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const email = loginInfo.email.trim();
    const password = loginInfo.password;

    if (!email || !password) {
      setError("Email and password are required.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        setAuthSession({
          jwtToken: result.jwtToken,
          username: result.username,
          email: result.email,
        });
        onAuthChange?.(true);
        navigate(redirectTarget, { replace: true });
      } else {
        setError(result.message || "Invalid email or password.");
      }
    } catch {
      setError("Unable to reach the server. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <AuthDoodles />
      <div className="auth-card">
        <div className="auth-header">
          <div className="auth-brand-pill">
            <span className="auth-brand-dot"></span>
            <span>Boardly Whiteboard</span>
          </div>
          <div className="auth-logo">
            <i className="fa-solid fa-pen-nib"></i>
          </div>
          <h1>Welcome back</h1>
          <p>Sign in to open your creative board</p>
        </div>

        {error && (
          <div className="auth-alert error" role="alert">
            <i className="fa-solid fa-circle-exclamation"></i>
            <span>{error}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="login-email">Email</label>
            <div className="auth-input-wrap">
              <i className="fa-regular fa-envelope auth-input-icon"></i>
              <input
                id="login-email"
                type="email"
                name="email"
                placeholder="you@example.com"
                value={loginInfo.email}
                onChange={handleChange}
                autoComplete="email"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="login-password">Password</label>
            <div className="auth-input-wrap">
              <i className="fa-solid fa-lock auth-input-icon"></i>
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="Enter your password"
                value={loginInfo.password}
                onChange={handleChange}
                autoComplete="current-password"
                minLength={6}
                required
              />
              <button
                type="button"
                className="auth-toggle-password"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <i className={`fa-regular ${showPassword ? "fa-eye-slash" : "fa-eye"}`}></i>
              </button>
            </div>
          </div>

          <button type="submit" className="auth-submit-btn" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <i className="fa-solid fa-spinner fa-spin"></i>
                <span>Signing in...</span>
              </>
            ) : (
              <>
                <span>Sign In</span>
                <i className="fa-solid fa-arrow-right"></i>
              </>
            )}
          </button>
        </form>

        <p className="auth-footer">
          Don&apos;t have an account?{" "}
          <Link to="/signup" state={location.state}>
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Login;
