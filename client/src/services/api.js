const BASE = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'udhaar_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);

async function request(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error('Cannot reach the server. Please try again.');
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // Expired or invalid token on a protected call: clear it and tell the app to log out
    if (res.status === 401 && token) {
      setToken(null);
      window.dispatchEvent(new Event('auth:logout'));
    }
    const err = new Error(data.errors?.[0]?.message || data.message || 'Something went wrong');
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  register: (body) => request('/auth/register', { method: 'POST', body }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  me: () => request('/auth/me'),
  dashboard: () => request('/dashboard'),
  reminders: (days = 7) => request('/reminders?days=' + days),
  insights: {
    risk: () => request('/insights/risk'),
    model: () => request('/insights/model'),
    forecast: (days = 30) => request('/insights/forecast?days=' + days),
  },
  customers: {
    list: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/customers${qs ? `?${qs}` : ''}`);
    },
    get: (id) => request(`/customers/${id}`),
    create: (body) => request('/customers', { method: 'POST', body }),
    update: (id, body) => request(`/customers/${id}`, { method: 'PUT', body }),
    remove: (id) => request(`/customers/${id}`, { method: 'DELETE' }),
    addTransaction: (id, body) => request(`/customers/${id}/transactions`, { method: 'POST', body }),
  },
  deleteTransaction: (id) => request(`/transactions/${id}`, { method: 'DELETE' }),
};