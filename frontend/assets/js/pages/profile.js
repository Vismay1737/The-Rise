import { getActiveUser, isLiveSession } from '../data-service.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { showAlert } from '../ui.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'profile.html',
  title: 'Settings & Profile',
  subtitle: 'Manage operator identity, workspace preferences, and reporting tools.'
});

document.getElementById('name').value = user.name || '';
document.getElementById('email').value = user.email || '';
document.getElementById('role').value = user.role || '';
document.getElementById('organization').value = user.organization || '';
document.getElementById('phone').value = user.phone || '';

const alertEl = document.getElementById('profile-alert');
document.getElementById('profile-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (isLiveSession()) {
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
      showAlert(alertEl, 'Profile saved to backend.', 'ok');
      return;
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
      return;
    }
  }
  showAlert(alertEl, 'Settings updated in demo preview.', 'ok');
});
