export const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://localhost:9000";

const TOKEN_KEY = "token";
const USER_KEY = "loggedInUser";
export const ACTIVE_BOARD_KEY = "boardly_active_board_id";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getLoggedInUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setAuthSession({ jwtToken, username, email }) {
  localStorage.setItem(TOKEN_KEY, jwtToken);
  localStorage.setItem(USER_KEY, JSON.stringify({ username, email }));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(ACTIVE_BOARD_KEY);
}

export function isAuthenticated() {
  return Boolean(getToken());
}
