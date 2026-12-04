import { apiRequest } from '../api.js';
import { setSession } from '../auth.js';
import { showAlert, clearAlert } from '../ui.js';

const form = document.getElementById('register-form');
const alertEl = document.getElementById('reg-alert');
const btn = document.getElementById('reg-btn');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert(alertEl);
  btn.disabled = true;
  btn.textContent = 'Creating account...';

  try {
    const res = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('name').value.trim(),
        email: document.getElementById('email').value.trim(),
        password: document.getElementById('password').value,
        role: document.getElementById('role').value,
        organization: document.getElementById('organization').value.trim()
      })
    });
    setSession(res.data.token, res.data.user);
    window.location.href = './dashboard.html';
  } catch (err) {
    showAlert(alertEl, err.message || 'Registration failed', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Create Account';
  }
});
