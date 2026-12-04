import { apiRequest } from '../api.js';
import { setSession, getToken } from '../auth.js';
import { showAlert, clearAlert } from '../ui.js';

if (getToken()) {
  window.location.href = './dashboard.html';
}

const form = document.getElementById('login-form');
const alertEl = document.getElementById('auth-alert');
const btn = document.getElementById('login-btn');

document.querySelectorAll('.demo-fill').forEach((button) => {
  button.addEventListener('click', () => {
    document.getElementById('email').value = button.dataset.email;
    document.getElementById('password').value = 'ColdSightDemo#2026';
  });
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert(alertEl);
  btn.disabled = true;
  btn.textContent = 'Signing in...';

  try {
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    setSession(res.data.token, res.data.user);
    window.location.href = './dashboard.html';
  } catch (err) {
    showAlert(alertEl, err.message || 'Login failed', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign In';
  }
});
