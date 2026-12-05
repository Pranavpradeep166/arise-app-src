// The ARISE server (server/): push reminders and Claude-written System messages.
// Its URL is public; the web build sets it through EXPO_PUBLIC_PUSH_URL, everything else uses the live one.
export const SERVER = process.env.EXPO_PUBLIC_PUSH_URL || 'https://arise-push.arise-push.workers.dev';
