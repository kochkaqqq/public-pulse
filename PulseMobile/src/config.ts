/* App-wide configuration. Override locally via app config extra if needed. */

import Constants from 'expo-constants';

const getFromExtra = (key: string) => {
  const extra = Constants.expoConfig?.extra as Record<string, unknown> | undefined;
  return extra?.[key] as string | undefined;
};

const PROD_API_URL = 'http://201.34.131.174:5050';

export const API_BASE_URL = __DEV__
  ? (getFromExtra('API_BASE_URL') ??
     process.env.EXPO_PUBLIC_API_URL ??
     PROD_API_URL)
  : PROD_API_URL;

export const STORAGE_KEYS = {
  apiKey: 'pulse.apiKey',
  worker: 'pulse.worker',
  accessToken: 'pulse.accessToken',
  refreshToken: 'pulse.refreshToken',
} as const;