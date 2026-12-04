import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'profile.html',
    title: 'User Profile',
    subtitle: 'Manage your COLD SIGHT identity and contact metadata.'
  });

  document.getElementById('name').value = user.name || '';
  document.getElementById('email').value = user.email || '';
  document.getElementById('role').value = user.role || '';
  document.getElementById('organization').value = user.organization || '';
  document.getElementById('phone').value = user.phone || '';

  const alertEl = document.getElementById('profile-alert');
  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: document.getElementById('name').value.trim(),
          organization: document.getElementById('organization').value.trim(),
          phone: document.getElementById('phone').value.trim()
        })
      });
      localStorage.setItem('cs_user', JSON.stringify(res.data.user));
      showAlert(alertEl, 'Profile updated successfully.', 'ok');
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });
}
