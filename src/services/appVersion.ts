import Constants from 'expo-constants';

/** From app.config.ts, so the number on screen and in a backup is the build's. */
export const APP_VERSION = Constants.expoConfig?.version ?? 'unknown';
