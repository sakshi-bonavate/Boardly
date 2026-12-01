import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("boardly_token"));
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem("boardly_user")); } catch { return null; }
  });

  const save = (t, u) => {
    localStorage.setItem("boardly_token", t);
    localStorage.setItem("boardly_user", JSON.stringify(u));
    setToken(t); setUser(u);
  };
  const logout = () => {
    localStorage.removeItem("boardly_token");
    localStorage.removeItem("boardly_user");
    setToken(null); setUser(null);
  };
  const login = async (email, password) => {
    const d = await api("/api/auth/login", { method: "POST", body: { email, password } });
    save(d.token, d.user);
  };
  const register = async (name, email, password) => {
    const d = await api("/api/auth/register", { method: "POST", body: { name, email, password } });
    save(d.token, d.user);
  };

  // Drop a stale/invalid token on startup
  useEffect(() => {
    if (token) api("/api/auth/me").catch(logout);
    // eslint-disable-next-line
  }, []);

  return <Ctx.Provider value={{ token, user, login, register, logout }}>{children}</Ctx.Provider>;
}
