
import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";

const Ctx = createContext(null);

export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const save = (t, u) => {
    localStorage.setItem("boardly_token", t);
    localStorage.setItem("boardly_user", JSON.stringify(u));
    setToken(t);
    setUser(u);
  };

  const logout = () => {
    localStorage.removeItem("boardly_token");
    localStorage.removeItem("boardly_user");
    setToken(null);
    setUser(null);
  };

  const login = async (email, password) => {
    const d = await api("/api/auth/login", {
      method: "POST",
      body: { email, password }
    });

    save(d.token, d.user);
  };

  const register = async (name, email, password) => {
    const d = await api("/api/auth/register", {
      method: "POST",
      body: { name, email, password }
    });

    save(d.token, d.user);
  };

  useEffect(() => {
    let active = true;

    const checkSession = async () => {
      const savedToken = localStorage.getItem("boardly_token");

      try {
        if (savedToken) {
          const result = await api("/api/auth/me");

          if (active) {
            setToken(savedToken);
            setUser(result.user);
          }
        }
      } catch (error) {
        if (active) {
          logout();
        }

        console.error("Authentication check failed:", error);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    checkSession();

    return () => {
      active = false;
    };
  }, []);

  return (
    <Ctx.Provider
      value={{ token, user, loading, login, register, logout }}
    >
      {children}
    </Ctx.Provider>
  );
}
