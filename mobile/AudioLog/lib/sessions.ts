import AsyncStorage from '@react-native-async-storage/async-storage';

export type WorkSession = {
  id: string;
  startedAt: string;
  endedAt: string;
  ticketRef?: string;
  audioId?: string;
  audioDate?: string;
};

const SESSIONS_KEY = '@work_sessions';
const ACTIVE_TIMER_KEY = '@active_timer_start';
const ACTIVE_NOTIF_KEY = '@active_timer_notif_id';

export async function getSessions(): Promise<WorkSession[]> {
  const raw = await AsyncStorage.getItem(SESSIONS_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function saveSession(session: WorkSession): Promise<void> {
  const sessions = await getSessions();
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify([session, ...sessions]));
}

export async function updateSession(id: string, patch: Partial<WorkSession>): Promise<void> {
  const sessions = await getSessions();
  const next = sessions.map((s) => (s.id === id ? { ...s, ...patch } : s));
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
}

export async function removeSession(id: string): Promise<void> {
  const sessions = await getSessions();
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.filter((s) => s.id !== id)));
}

export async function getActiveTimerStart(): Promise<string | null> {
  return AsyncStorage.getItem(ACTIVE_TIMER_KEY);
}
export async function setActiveTimerStart(iso: string): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_TIMER_KEY, iso);
}
export async function clearActiveTimerStart(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_TIMER_KEY);
}

export async function getActiveNotifId(): Promise<string | null> {
  return AsyncStorage.getItem(ACTIVE_NOTIF_KEY);
}
export async function setActiveNotifId(id: string): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_NOTIF_KEY, id);
}
export async function clearActiveNotifId(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_NOTIF_KEY);
}
