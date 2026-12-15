import axios from 'axios';
import  store  from '@/redux/store';
import { logout, setUser } from '@/redux/authSlice';
import { toast } from 'sonner';
import { backend_url } from '@/constants';
import { SALON } from '@/constants/brand';

const axiosInstance = axios.create({
  baseURL: backend_url,
  withCredentials: true,
});

// A random id for this browser, sent with every request. Salon copies use it to tie a login to the
// person's own phone (other devices need the owner's approval). Clearing site data makes a new one.
const DEVICE_KEY = 'crm.deviceId';
export const deviceId = () => {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!/^[A-Za-z0-9-]{16,64}$/.test(id || '')) {
      id = window.crypto?.randomUUID ? window.crypto.randomUUID() : Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
};

// Request interceptor
axiosInstance.interceptors.request.use(
  (config) => {
    const id = SALON ? deviceId() : '';
    if (id) config.headers['X-Device-Id'] = id;
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

axiosInstance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response) {
      const { status, data } = error.response;
      const message = data?.message || 'Something went wrong';

      // HR set this password (e.g. flagged after someone was signed in): go and choose a new one
      if (status === 403 && data?.code === 'MUST_CHANGE_PASSWORD') {
        const { user, token } = store.getState().auth;
        if (user && !user.mustChangePassword) store.dispatch(setUser({ user: { ...user, mustChangePassword: true }, token }));
        if (window.location.pathname !== '/change-password') window.location.assign('/change-password');
      }

      // Salon copies: this login was used on another device, so this session ended
      if (status === 401 && data?.code === 'SESSION_REPLACED' && store.getState().auth.user) {
        toast.error(message, { duration: 10000 });
        store.dispatch(logout());
        localStorage.removeItem('token');
        if (window.location.pathname !== '/login') setTimeout(() => window.location.assign('/login'), 1500);
      }

      // 🔴 Handle ALL 401 errors
      // if (status === 401) {
      //   toast.error('Session expired. Please login again.');

      //   store.dispatch(logout());
      //   localStorage.removeItem('token');
      //   delete axiosInstance.defaults.headers.common['Authorization'];

      //   if (window.location.pathname !== '/login') {
      //     window.location.href = '/login';
      //   }
      // } 
      // else {
      //   toast.error(message);
      // }
    } 
    else {
      toast.error('Network error. Please check your connection.');
    }

    return Promise.reject(error);
  }
);


export default axiosInstance;