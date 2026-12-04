import { apiRequest } from './api.js';

export function getToken() {
  return localStorage.getItem('cs_token');
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem('cs_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setSession(token, user) {
  localStorage.setItem('cs_token', token);
  localStorage.setItem('cs_user', JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem('cs_token');
  localStorage.removeItem('cs_user');
}

export async function requireAuth() {
  const token = getToken();
  if (!token) {
    window.location.href = './login.html';
    return null;
  }
  try {
    const res = await apiRequest('/api/auth/me');
    localStorage.setItem('cs_user', JSON.stringify(res.data.user));
    return res.data.user;
  } catch {
    clearSession();
    window.location.href = './login.html';
    return null;
  }
}

export async function logoutAndRedirect() {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } catch {
    // Clear local session regardless of network outcome
  }
  clearSession();
  window.location.href = './login.html';
}
