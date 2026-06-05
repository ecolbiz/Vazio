import { Audio } from 'expo-av';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { BASE_URL } from '@/lib/api';
import { clearToken, getToken } from '@/lib/auth';
import {
  clearActiveNotifId,
  clearActiveTimerStart,
  getActiveNotifId,
  getActiveTimerStart,
  saveSession,
  setActiveNotifId,
  setActiveTimerStart,
} from '@/lib/sessions';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

type Keyword = { name: string; type: string };
type KeywordSet = { id: string; name: string; keywords: Keyword[] };

function calcElapsed(start: Date): string {
  const secs = Math.floor((Date.now() - start.getTime()) / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return [h > 0 ? String(h) : null, String(m).padStart(h > 0 ? 2 : 1, '0'), String(s).padStart(2, '0')]
    .filter(Boolean)
    .join(':');
}

async function setupNotificationChannel() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('timer', {
      name: 'Cronômetro',
      importance: Notifications.AndroidImportance.HIGH,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      vibrationPattern: [0],
      enableLights: false,
    });
  }
}

export default function RecordScreen() {
  const [recording, setRecording] = useState<Audio.Recording | null>(null);
  const [uploading, setUploading] = useState(false);
  const [cpcs, setCpcs] = useState<KeywordSet[]>([]);

  const [timerActive, setTimerActive] = useState(false);
  const [timerDisplay, setTimerDisplay] = useState('0:00');
  const timerStartRef = useRef<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const notifIdRef = useRef<string | null>(null);

  useEffect(() => {
    setupNotificationChannel();

    (async () => {
      const stored = await getActiveTimerStart();
      if (stored) {
        const start = new Date(stored);
        timerStartRef.current = start;
        setTimerActive(true);
        setTimerDisplay(calcElapsed(start));
        intervalRef.current = setInterval(() => {
          setTimerDisplay(calcElapsed(start));
        }, 1000);
        const savedNotifId = await getActiveNotifId();
        if (savedNotifId) notifIdRef.current = savedNotifId;
      }
    })();

    const appStateSub = AppState.addEventListener('change', async (state) => {
      if (state === 'active' && timerStartRef.current) {
        setTimerDisplay(calcElapsed(timerStartRef.current));
      }
      if (state === 'background' && timerStartRef.current) {
        // Cancel previous and resend so notification is fresh on lock screen
        if (notifIdRef.current) {
          try { await Notifications.dismissNotificationAsync(notifIdRef.current); } catch {}
        }
        try {
          const timeStr = timerStartRef.current.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
          const id = await Notifications.scheduleNotificationAsync({
            content: {
              title: 'Jornada em andamento',
              body: `Iniciada às ${timeStr} · ${calcElapsed(timerStartRef.current)}`,
              ...(Platform.OS === 'android' && { sticky: true, channelId: 'timer' }),
            },
            trigger: null,
          });
          notifIdRef.current = id;
          await setActiveNotifId(id);
        } catch {}
      }
    });

    return () => {
      appStateSub.remove();
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const res = await fetch(`${BASE_URL}/keyword-sets/mine`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) setCpcs(await res.json());
      } catch {}
    })();
  }, []);

  async function handleLogout() {
    await clearToken();
    router.replace('/login');
  }

  async function startRecording() {
    const { granted } = await Audio.requestPermissionsAsync();
    if (!granted) {
      Alert.alert('Permissão negada', 'Habilite o microfone nas configurações do celular.');
      return;
    }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
    const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
    setRecording(recording);
  }

  async function stopAndSave() {
    if (!recording) return;
    await recording.stopAndUnloadAsync();
    const uri = recording.getURI();
    setRecording(null);
    if (!uri) return;
    setUploading(true);
    try {
      const token = await getToken();
      const form = new FormData();
      form.append('audio', { uri, name: `audio_${Date.now()}.m4a`, type: 'audio/m4a' } as any);
      const res = await fetch(`${BASE_URL}/audios`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) { await clearToken(); router.replace('/login'); return; }
      if (!res.ok) throw new Error(data?.error || `Erro ${res.status}`);
      Alert.alert('Salvo!', 'Áudio enviado com sucesso.');
    } catch (err: any) {
      Alert.alert('Erro', err?.message || 'Não foi possível salvar o áudio.');
    } finally {
      setUploading(false);
    }
  }

  async function startTimer() {
    const start = new Date();
    timerStartRef.current = start;
    setTimerActive(true);
    setTimerDisplay(calcElapsed(start));
    await setActiveTimerStart(start.toISOString());

    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setTimerDisplay(calcElapsed(start));
    }, 1000);

    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status === 'granted') {
        const timeStr = start.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const notifId = await Notifications.scheduleNotificationAsync({
          content: {
            title: 'Jornada em andamento',
            body: `Iniciada às ${timeStr}`,
            ...(Platform.OS === 'android' && { sticky: true, channelId: 'timer' }),
          },
          trigger: null,
        });
        notifIdRef.current = notifId;
        await setActiveNotifId(notifId);
      }
    } catch {}
  }

  async function stopTimer() {
    if (!timerStartRef.current) return;

    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }

    const startedAt = timerStartRef.current.toISOString();
    const endedAt = new Date().toISOString();
    timerStartRef.current = null;
    setTimerActive(false);
    setTimerDisplay('0:00');

    await clearActiveTimerStart();

    const notifId = notifIdRef.current || await getActiveNotifId();
    if (notifId) {
      try { await Notifications.dismissNotificationAsync(notifId); } catch {}
      notifIdRef.current = null;
      await clearActiveNotifId();
    }

    await saveSession({
      id: `session_${Date.now()}`,
      startedAt,
      endedAt,
    });

    Alert.alert('Jornada encerrada', 'Registro salvo na aba Registros.');
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Audio Log</Text>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
          <Text style={styles.logoutText}>Sair</Text>
        </TouchableOpacity>
      </View>

      {/* Recording section */}
      {recording && (
        <View style={styles.recordingIndicator}>
          <View style={styles.dot} />
          <Text style={styles.recordingText}>Gravando...</Text>
        </View>
      )}
      {uploading ? (
        <View style={styles.uploadingContainer}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.uploadingText}>Salvando áudio...</Text>
        </View>
      ) : recording ? (
        <TouchableOpacity style={[styles.button, styles.stopButton]} onPress={stopAndSave}>
          <Text style={styles.buttonText}>Parar e Salvar</Text>
        </TouchableOpacity>
      ) : (
        <TouchableOpacity style={[styles.button, styles.startButton]} onPress={startRecording}>
          <Text style={styles.buttonText}>Iniciar Gravação</Text>
        </TouchableOpacity>
      )}

      <View style={styles.divider} />

      {/* Timer section */}
      <View style={styles.timerSection}>
        <Text style={styles.timerLabel}>Jornada de trabalho</Text>
        {timerActive && (
          <View style={styles.timerDisplay}>
            <View style={styles.timerDot} />
            <Text style={styles.timerTime}>{timerDisplay}</Text>
          </View>
        )}
        <TouchableOpacity
          style={[styles.button, timerActive ? styles.timerStopButton : styles.timerStartButton]}
          onPress={timerActive ? stopTimer : startTimer}
        >
          <Text style={styles.buttonText}>{timerActive ? 'Parar jornada' : 'Iniciar jornada'}</Text>
        </TouchableOpacity>
      </View>

      {/* CPCs */}
      {cpcs.length > 0 && (
        <View style={styles.cpcSection}>
          <Text style={styles.cpcSectionTitle}>Conjuntos de palavras-chave</Text>
          {cpcs.map((cpc) => (
            <View key={cpc.id} style={styles.cpcCard}>
              <Text style={styles.cpcName}>{cpc.name}</Text>
              <View style={styles.keywordList}>
                {(cpc.keywords || []).map((kw, i) => (
                  <View key={i} style={styles.keywordRow}>
                    <Text style={styles.keywordName}>{kw.name}</Text>
                    <Text style={styles.keywordType}>{kw.type}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'center', backgroundColor: '#fff', gap: 24, paddingTop: 60, paddingBottom: 40 },
  topBar: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24 },
  title: { fontSize: 28, fontWeight: 'bold', color: '#111' },
  logoutBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: '#ddd' },
  logoutText: { fontSize: 14, color: '#666' },
  recordingIndicator: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#EF4444' },
  recordingText: { fontSize: 16, color: '#EF4444', fontWeight: '500' },
  button: { paddingHorizontal: 48, paddingVertical: 20, borderRadius: 50, minWidth: 220, alignItems: 'center' },
  startButton: { backgroundColor: '#22C55E' },
  stopButton: { backgroundColor: '#EF4444' },
  timerStartButton: { backgroundColor: '#2563EB' },
  timerStopButton: { backgroundColor: '#F59E0B' },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  uploadingContainer: { alignItems: 'center', gap: 12 },
  uploadingText: { fontSize: 16, color: '#666' },
  divider: { width: '85%', height: 1, backgroundColor: '#e5e7eb' },
  timerSection: { alignItems: 'center', gap: 14 },
  timerLabel: { fontSize: 13, fontWeight: '700', color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 },
  timerDisplay: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timerDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#F59E0B' },
  timerTime: { fontSize: 42, fontWeight: '700', color: '#111', fontVariant: ['tabular-nums'] },
  cpcSection: { width: '100%', paddingHorizontal: 20, gap: 12 },
  cpcSectionTitle: { fontSize: 13, fontWeight: '700', color: '#888', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4 },
  cpcCard: { borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 14, backgroundColor: '#f9fafb', gap: 8 },
  cpcName: { fontSize: 15, fontWeight: '700', color: '#111' },
  keywordList: { gap: 4 },
  keywordRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  keywordName: { fontSize: 14, color: '#374151', fontWeight: '500' },
  keywordType: { fontSize: 12, color: '#6366f1', fontWeight: '600', backgroundColor: '#ede9fe', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
});
