import { GraduationCap, Hourglass, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { login as apiLogin } from "../services/api";
import { useAuth } from "../hooks/useAuth";

const Login = () => {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { loginUser } = useAuth();
  const navigate = useNavigate();

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleSubmit = async () => {
    setError("");
    if (!form.email || !form.password)
      return setError("All fields are required");
    setLoading(true);
    try {
      const res = await apiLogin(form);
      loginUser(res.data.token, res.data.user);
      navigate("/");
    } catch (err) {
      if (err.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
        navigate('/check-email', { state: { email: form.email, message: 'Verify your email before signing in. Request a link below.' } });
      } else setError(err?.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-card-header">
          <div className="auth-card-icon"><GraduationCap /></div>
          <h1 className="auth-card-title">Welcome Back</h1>
          <p className="auth-card-subtitle">
            Sign in to your DoubtSolve account
          </p>
        </div>

        {error && <div className="alert alert-error"><TriangleAlert /> {error}</div>}

        <div className="form-group">
          <label className="form-label">Email Address</label>
          <input
            type="email"
            className="form-input"
            placeholder="you@university.edu"
            value={form.email}
            onChange={set("email")}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Password</label>
          <input
            type="password"
            className="form-input"
            placeholder="Your password"
            value={form.password}
            onChange={set("password")}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          />
        </div>

        <button
          className="btn btn-primary"
          style={{ width: "100%", justifyContent: "center", padding: "13px" }}
          onClick={handleSubmit}
          disabled={loading}
        >
          {loading ? <><Hourglass /> Signing in...</> : "→ Sign In"}
        </button>

        <div className="auth-footer">
          Don't have an account? <Link to="/register">Create one →</Link>
        </div>
      </div>
    </div>
  );
};

export default Login;
