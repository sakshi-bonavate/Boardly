import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthDoodles from "../components/AuthDoodles";
import { API_BASE_URL } from "../utils/auth";
import "./Auth.css";

function Signup() {
  const [signupInfo, setSignupInfo] = useState({
    username: "",
    email: "",
    password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setSignupInfo((prev) => ({ ...prev, [name]: value }));
    if (error) setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const username = signupInfo.username.trim();
    const email = signupInfo.email.trim();
    const password = signupInfo.password;

    if (!username || !email || !password) {
      setError("Username, email, and password are required.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setSuccessMsg("");

    try {
      const response = await fetch(`${API_BASE_URL}/auth/signup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, email, password }),
      });

      const result = await response.json();

      if (response.ok && result.success) {
        setSuccessMsg("Account created! Redirecting to login...");
        setTimeout(() => {
          navigate("/login", { state: location.state, replace: true });
        }, 900);
      } else {
        setError(result.message || "Signup failed. Please check your details.");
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
          <h1>Create account</h1>
          <p>Start sketching and collaborating on Boardly</p>
        </div>

        {error && (
          <div className="auth-alert error" role="alert">
            <i className="fa-solid fa-circle-exclamation"></i>
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="auth-alert success" role="status">
            <i className="fa-solid fa-circle-check"></i>
            <span>{successMsg}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="signup-username">Username</label>
            <div className="auth-input-wrap">
              <i className="fa-regular fa-user auth-input-icon"></i>
              <input
                id="signup-username"
                type="text"
                name="username"
                placeholder="Your name"
                value={signupInfo.username}
                onChange={handleChange}
                autoComplete="name"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="signup-email">Email</label>
            <div className="auth-input-wrap">
              <i className="fa-regular fa-envelope auth-input-icon"></i>
              <input
                id="signup-email"
                type="email"
                name="email"
                placeholder="you@example.com"
                value={signupInfo.email}
                onChange={handleChange}
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="auth-field">
            <label htmlFor="signup-password">Password</label>
            <div className="auth-input-wrap">
              <i className="fa-solid fa-lock auth-input-icon"></i>
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="At least 6 characters"
                value={signupInfo.password}
                onChange={handleChange}
                autoComplete="new-password"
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
                <span>Creating account...</span>
              </>
            ) : (
              <>
                <span>Create Account</span>
                <i className="fa-solid fa-arrow-right"></i>
              </>
            )}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account?{" "}
          <Link to="/login" state={location.state}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Signup;
