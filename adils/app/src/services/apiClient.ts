import axios from 'axios';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// NOTE: the store is loaded lazily (inside the interceptors) to avoid a
// require cycle: useAppStore -> apiClient -> useAppStore
const getStore = () => require('../store/useAppStore').useAppStore;

const getNativeApiBaseUrl = () => {
  const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.replace(/:\d+$/, '');

  if (__DEV__ && host) {
    return `http://${host}:5000/api/v1`;
  }

  if (configuredUrl) return configuredUrl;

  return host
    ? `http://${host}:5000/api/v1`
    : 'http://localhost:5000/api/v1';
};

const API_BASE_URL =
  Platform.OS === 'web'
    ? process.env.EXPO_PUBLIC_WEB_API_URL ||
      `http://${typeof window === 'undefined' ? 'localhost' : window.location.hostname}:5000/api/v1`
    : getNativeApiBaseUrl();

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Request Interceptor: Inject Auth Token from Zustand Store
apiClient.interceptors.request.use(
  async (config) => {
    const token = getStore().getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Global Error Handling
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response ? error.response.status : null;

    if (status === 401) {
      console.warn('Unauthorized! Logging out user.');
      getStore().getState().logout();
    } else if (status === 500) {
      console.error('Internal Server Error. Please try again later.');
    }

    return Promise.reject(error);
  }
);
