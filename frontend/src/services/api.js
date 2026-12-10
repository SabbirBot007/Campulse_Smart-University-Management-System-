import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || '/api';

export const BACKEND_ORIGIN =
  import.meta.env.VITE_SOCKET_URL ||
  (import.meta.env.VITE_API_URL
    ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
    : typeof window !== 'undefined'
    ? window.location.origin
    : 'http://localhost:5000');

export const TOKEN_STORAGE_KEY = 'campulse_jwt_token';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 25000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT Bearer token to every outbound API request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle 401 unauthorized responses globally (revoked/expired JWT)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const code = error?.response?.data?.error?.code;
    if (
      status === 401 &&
      code &&
      ['SESSION_REVOKED', 'TOKEN_EXPIRED', 'INVALID_TOKEN', 'MISSING_AUTH_TOKEN'].includes(code)
    ) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.dispatchEvent(
        new CustomEvent('campulse:unauthorized', {
          detail: {
            code,
            message:
              error?.response?.data?.error?.message ||
              'Your session has expired. Please sign in again.',
          },
        })
      );
    }
    return Promise.reject(error);
  }
);

/**
 * Extracts a clean, user-friendly error message & field map from an Axios error.
 */
export function parseApiError(error, fallbackMessage = 'Something went wrong. Please try again.') {
  if (!error) return { message: fallbackMessage, code: 'UNKNOWN', fieldErrors: {}, details: null };

  const resp = error.response?.data;
  if (resp?.error) {
    const fieldErrors = {};
    if (Array.isArray(resp.error.details)) {
      resp.error.details.forEach((item) => {
        if (item.field) {
          fieldErrors[item.field] = item.message;
        }
      });
    }
    return {
      message: resp.error.message || fallbackMessage,
      code: resp.error.code || 'API_ERROR',
      fieldErrors,
      details: resp.error.details || null,
      status: error.response?.status,
    };
  }

  if (error.code === 'ERR_NETWORK' || !error.response) {
    return {
      message:
        'Unable to reach the Campulse backend server. Please verify the API is running on port 5000.',
      code: 'NETWORK_ERROR',
      fieldErrors: {},
      details: null,
      status: 0,
    };
  }

  return {
    message: error.message || fallbackMessage,
    code: 'REQUEST_ERROR',
    fieldErrors: {},
    details: null,
    status: error.response?.status,
  };
}

// ============================================================================
// Modular Endpoint Wrappers (100% aligned with backend/src/routes/*)
// ============================================================================

export const healthApi = {
  check: () => api.get('/health').then((r) => r.data),
};

export const authApi = {
  getConfig: () => api.get('/auth/config').then((r) => r.data),
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  google: (payload) => api.post('/auth/google', payload).then((r) => r.data),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
};

export const userApi = {
  getProfile: () => api.get('/users/profile').then((r) => r.data),
  updateProfile: (payload) => api.put('/users/profile', payload).then((r) => r.data),
  getResults: () => api.get('/users/results').then((r) => r.data),
};

export const courseApi = {
  list: (params = {}) => api.get('/courses', { params }).then((r) => r.data),
  getById: (courseId) => api.get(`/courses/${courseId}`).then((r) => r.data),
  create: (payload) => api.post('/courses', payload).then((r) => r.data),
  enroll: (courseId, payload = {}) =>
    api.post(`/courses/${courseId}/enroll`, payload).then((r) => r.data),
  getStudents: (courseId) =>
    api.get(`/courses/${courseId}/students`).then((r) => r.data),
  getResults: (courseId) =>
    api.get(`/courses/${courseId}/results`).then((r) => r.data),
  postResult: (courseId, payload) =>
    api.post(`/courses/${courseId}/results`, payload).then((r) => r.data),
};

export const attendanceApi = {
  startSession: (payload) => api.post('/attendance/sessions', payload).then((r) => r.data),
  getActiveSessions: () => api.get('/attendance/sessions/active').then((r) => r.data),
  getSessionDetails: (sessionId) =>
    api.get(`/attendance/sessions/${sessionId}`).then((r) => r.data),
  closeSession: (sessionId) =>
    api.patch(`/attendance/sessions/${sessionId}/close`).then((r) => r.data),
  checkIn: (payload) => api.post('/attendance/checkin', payload).then((r) => r.data),
  getHeatmap: (courseId, params = {}) =>
    api.get(`/attendance/heatmap/${courseId}`, { params }).then((r) => r.data),
};

export const cvApi = {
  list: () => api.get('/cv').then((r) => r.data),
  getById: (resumeId) => api.get(`/cv/${resumeId}`).then((r) => r.data),
  generate: (payload) => api.post('/cv/generate', payload).then((r) => r.data),
  compile: (payload) => api.post('/cv/compile', payload).then((r) => r.data),
  update: (resumeId, payload) => api.put(`/cv/${resumeId}`, payload).then((r) => r.data),
  remove: (resumeId) => api.delete(`/cv/${resumeId}`).then((r) => r.data),
};

export const summarizerApi = {
  upload: (file, courseId) => {
    const formData = new FormData();
    formData.append('file', file);
    if (courseId) {
      formData.append('courseId', courseId);
    }
    return api
      .post('/summarizer/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 45000,
      })
      .then((r) => r.data);
  },
  getHistory: (params = {}) => api.get('/summarizer/history', { params }).then((r) => r.data),
  getById: (summaryId) => api.get(`/summarizer/${summaryId}`).then((r) => r.data),
  remove: (summaryId) => api.delete(`/summarizer/${summaryId}`).then((r) => r.data),
};

export const assistantApi = {
  chat: (message) => api.post('/assistant/chat', { message }).then((r) => r.data),
  getHistory: (limit = 50) =>
    api.get('/assistant/history', { params: { limit } }).then((r) => r.data),
};

export const adminApi = {
  getStats: () => api.get('/admin/stats').then((r) => r.data),
  listUsers: (params = {}) => api.get('/admin/users', { params }).then((r) => r.data),
  updateUserRole: (userId, role) =>
    api.patch(`/admin/users/${userId}/role`, { role }).then((r) => r.data),
  updateStudentResult: (userId, payload) =>
    api.patch(`/admin/users/${userId}/result`, payload).then((r) => r.data),
  listKnowledge: (params = {}) => api.get('/admin/knowledge', { params }).then((r) => r.data),
  upsertKnowledge: (payload) => api.post('/admin/knowledge', payload).then((r) => r.data),
  deleteKnowledge: (id) => api.delete(`/admin/knowledge/${id}`).then((r) => r.data),
};

export default api;
