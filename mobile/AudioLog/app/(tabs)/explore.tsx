import { Audio } from 'expo-av';
import { useFocusEffect } from '@react-navigation/native';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { BASE_URL, SERVER_URL } from '@/lib/api';
import { clearToken, getToken } from '@/lib/auth';

type AudioItem = {
  id: string;
  filePath: string;
  status: 'PENDING' | 'TRANSCRIBED' | 'FAILED';
  hidden: boolean;
  createdAt: string;
  durationSeconds?: number | null;
  transcription?: { auditedAt: string | null };
};

function fmtDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

const STATUS_LABEL: Record<string, { text: string; color: string }> = {
  TRANSCRIBED: { text: 'Transcrito', color: '#22C55E' },
  FAILED: { text: 'Falhou', color: '#EF4444' },
  PENDING: { text: 'Processando', color: '#F59E0B' },
};

type Keyword = { name: string; type: string; options?: any[] };
type TranscriptionData = {
  fullText: string;
  fields: Record<string, string>;
  keywordSet?: { keywords: Keyword[] } | null;
  auditedAt: string | null;
  sessionStartedAt: string | null;
  sessionEndedAt: string | null;
};

function fmtHHMM(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function computeElapsed(startHHMM: string, endHHMM: string): string {
  if (!startHHMM || !endHHMM) return '';
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if ([sh, sm, eh, em].some(isNaN)) return '';
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60;
  if (diff < 1) diff = 1;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function TranscriptionViewer({ audioId, onClose }: { audioId: string; onClose: () => void }) {
  const [data, setData] = useState<TranscriptionData | null>(null);
  const [loadingT, setLoadingT] = useState(true);
  const [editedFields, setEditedFields] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (!token) return;
      try {
        const res = await fetch(`${BASE_URL}/audios/${audioId}/transcription`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const t = await res.json();
          setData(t);
          // Pre-fill editable time fields from session if fields are empty
          const kws: Keyword[] = t.keywordSet?.keywords || [];
          const init: Record<string, string> = { ...(t.fields || {}) };
          for (const kw of kws) {
            if (kw.type === 'StartTime' && !init[kw.name]) init[kw.name] = fmtHHMM(t.sessionStartedAt);
            if (kw.type === 'EndTime' && !init[kw.name]) init[kw.name] = fmtHHMM(t.sessionEndedAt);
          }
          const stKw = kws.find((kw) => kw.type === 'StartTime');
          const etKw = kws.find((kw) => kw.type === 'EndTime');
          if (stKw && etKw) {
            const elapsed = computeElapsed(init[stKw.name] || '', init[etKw.name] || '');
            if (elapsed) for (const kw of kws) { if (kw.type === 'ElapsedTime' && !init[kw.name]) init[kw.name] = elapsed; }
          }
          setEditedFields(init);
        }
      } catch {}
      setLoadingT(false);
    })();
  }, [audioId]);

  const keywords: Keyword[] = data?.keywordSet?.keywords || Object.keys(data?.fields || {}).map((k) => ({ name: k, type: 'String' }));
  const stKw = keywords.find((kw) => kw.type === 'StartTime');
  const etKw = keywords.find((kw) => kw.type === 'EndTime');
  const isAudited = !!data?.auditedAt;

  function updateTimeField(name: string, type: string, value: string) {
    setEditedFields((f) => {
      const updated = { ...f, [name]: value };
      const sv = type === 'StartTime' ? value : (f[stKw?.name || ''] || '');
      const ev = type === 'EndTime' ? value : (f[etKw?.name || ''] || '');
      const elapsed = computeElapsed(sv, ev);
      if (elapsed) for (const kw of keywords) { if (kw.type === 'ElapsedTime') updated[kw.name] = elapsed; }
      return updated;
    });
  }

  async function handleSave() {
    setSaving(true);
    try {
      const token = await getToken();
      await fetch(`${BASE_URL}/audios/${audioId}/transcription`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: editedFields }),
      });
      setData((d) => d ? { ...d, fields: editedFields } : d);
    } catch {}
    setSaving(false);
  }

  const hasTimeFields = keywords.some((kw) => kw.type === 'StartTime' || kw.type === 'EndTime');

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={tv.container}>
        <View style={tv.header}>
          <Text style={tv.title}>Transcrição</Text>
          <View style={tv.headerRight}>
            {hasTimeFields && !isAudited && (
              <TouchableOpacity style={tv.saveBtn} onPress={handleSave} disabled={saving}>
                <Text style={tv.saveBtnText}>{saving ? '...' : 'Salvar'}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={onClose}>
              <Text style={tv.close}>Fechar</Text>
            </TouchableOpacity>
          </View>
        </View>
        {loadingT ? (
          <View style={tv.centered}><ActivityIndicator size="large" color="#2563EB" /></View>
        ) : !data ? (
          <View style={tv.centered}><Text style={tv.empty}>Transcrição não disponível.</Text></View>
        ) : (
          <ScrollView contentContainerStyle={tv.body}>
            {data.auditedAt && (
              <View style={tv.auditedBanner}>
                <Text style={tv.auditedText}>Auditado em {formatDate(data.auditedAt)}</Text>
              </View>
            )}
            {keywords.length > 0 && (
              <View style={tv.section}>
                <Text style={tv.sectionLabel}>Campos extraídos</Text>
                {keywords.map((kw) => {
                  const isStartTime = kw.type === 'StartTime';
                  const isEndTime = kw.type === 'EndTime';
                  const isElapsedTime = kw.type === 'ElapsedTime';
                  const liveElapsed = (isElapsedTime && stKw && etKw)
                    ? computeElapsed(editedFields[stKw.name] || '', editedFields[etKw.name] || '')
                    : null;
                  const displayVal = isElapsedTime
                    ? (liveElapsed || editedFields[kw.name] || '—')
                    : (editedFields[kw.name] || data.fields[kw.name] || '—');

                  return (
                    <View key={kw.name} style={tv.fieldRow}>
                      <View style={tv.fieldLeft}>
                        <Text style={tv.fieldName}>{kw.name}</Text>
                        <Text style={tv.fieldType}>{kw.type}</Text>
                      </View>
                      {(isStartTime || isEndTime) && !isAudited ? (
                        <TextInput
                          style={tv.timeInput}
                          value={editedFields[kw.name] || ''}
                          onChangeText={(v) => updateTimeField(kw.name, kw.type, v)}
                          placeholder="HH:MM"
                          keyboardType="numbers-and-punctuation"
                          maxLength={5}
                        />
                      ) : (
                        <Text style={isElapsedTime ? tv.sessionVal : (isStartTime || isEndTime) ? tv.sessionVal : tv.fieldVal}>
                          {displayVal}
                        </Text>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
            <View style={tv.section}>
              <Text style={tv.sectionLabel}>Transcrição completa</Text>
              <Text style={tv.fullText}>{data.fullText || '(sem texto)'}</Text>
            </View>
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const tv = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  title: { fontSize: 18, fontWeight: '700', color: '#111' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  saveBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, backgroundColor: '#2563EB' },
  saveBtnText: { fontSize: 14, color: '#fff', fontWeight: '600' },
  close: { fontSize: 16, color: '#2563EB' },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  empty: { fontSize: 15, color: '#999', textAlign: 'center' },
  body: { padding: 20, gap: 24 },
  auditedBanner: { backgroundColor: 'rgba(139,92,246,0.08)', borderRadius: 10, padding: 10, borderWidth: 1, borderColor: 'rgba(139,92,246,0.25)' },
  auditedText: { fontSize: 13, color: '#8B5CF6', fontWeight: '600', textAlign: 'center' },
  section: { gap: 10 },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#888', textTransform: 'uppercase', letterSpacing: 0.5 },
  fieldRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  fieldLeft: { gap: 2 },
  fieldName: { fontSize: 13, fontWeight: '600', color: '#2563EB', fontVariant: ['small-caps'] },
  fieldType: { fontSize: 10, color: '#9CA3AF' },
  fieldVal: { flex: 1, fontSize: 14, color: '#111', textAlign: 'right' },
  sessionVal: { flex: 1, fontSize: 14, fontWeight: '700', color: '#D97706', textAlign: 'right', fontVariant: ['tabular-nums'] },
  timeInput: { flex: 1, fontSize: 14, fontWeight: '700', color: '#D97706', textAlign: 'right', fontVariant: ['tabular-nums'], borderBottomWidth: 1, borderBottomColor: '#D97706', paddingVertical: 2, minWidth: 60 },
  fullText: { fontSize: 14, lineHeight: 22, color: '#374151', backgroundColor: '#F9FAFB', borderRadius: 10, padding: 14 },
});

export default function RecordingsScreen() {
  const [audios, setAudios] = useState<AudioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [transcriptionAudioId, setTranscriptionAudioId] = useState<string | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  async function fetchAudios(silent = false, includeHidden = showHidden) {
    const token = await getToken();
    if (!token) { router.replace('/login'); return; }
    if (!silent) setLoading(true);
    const url = `${BASE_URL}/audios/mine${includeHidden ? '?showHidden=true' : ''}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) { await clearToken(); router.replace('/login'); return; }
    const data = await res.json();
    setAudios(Array.isArray(data) ? data : []);
    setLoading(false);
    setRefreshing(false);
  }

  useFocusEffect(useCallback(() => { fetchAudios(true); }, []));

  function toggleShowHidden() {
    const next = !showHidden;
    setShowHidden(next);
    fetchAudios(false, next);
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchAudios(true);
  }, [showHidden]);

  async function togglePlay(item: AudioItem) {
    if (playingId === item.id) {
      await soundRef.current?.stopAsync();
      await soundRef.current?.unloadAsync();
      soundRef.current = null;
      setPlayingId(null);
      return;
    }
    if (soundRef.current) {
      await soundRef.current.stopAsync();
      await soundRef.current.unloadAsync();
      soundRef.current = null;
    }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
    const { sound } = await Audio.Sound.createAsync({ uri: `${SERVER_URL}/${item.filePath}` });
    soundRef.current = sound;
    setPlayingId(item.id);
    await sound.playAsync();
    sound.setOnPlaybackStatusUpdate((status) => {
      if ('didJustFinish' in status && status.didJustFinish) {
        setPlayingId(null);
        sound.unloadAsync();
        soundRef.current = null;
      }
    });
  }

  async function handleDelete(item: AudioItem) {
    Alert.alert(
      'Remover áudio',
      'Tem certeza que deseja remover esta gravação?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover', style: 'destructive',
          onPress: async () => {
            const token = await getToken();
            const res = await fetch(`${BASE_URL}/audios/${item.id}`, {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.status === 401) { await clearToken(); router.replace('/login'); return; }
            if (res.ok || res.status === 204) {
              setAudios((prev) => prev.filter((a) => a.id !== item.id));
            } else {
              Alert.alert('Erro', 'Não foi possível remover o áudio.');
            }
          },
        },
      ]
    );
  }

  async function handleHide(item: AudioItem) {
    Alert.alert(
      'Ocultar gravação',
      'A gravação auditada não pode ser removida, mas será ocultada desta lista. Deseja continuar?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Ocultar',
          onPress: async () => {
            const token = await getToken();
            const res = await fetch(`${BASE_URL}/audios/${item.id}/hide`, {
              method: 'PATCH',
              headers: { Authorization: `Bearer ${token}` },
            });
            if (res.status === 401) { await clearToken(); router.replace('/login'); return; }
            if (res.ok || res.status === 204) {
              setAudios((prev) => prev.filter((a) => a.id !== item.id));
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Minhas Gravações</Text>
        <TouchableOpacity style={styles.toggleBtn} onPress={toggleShowHidden}>
          <Text style={styles.toggleText}>{showHidden ? 'Ocultar ocultas' : 'Mostrar ocultas'}</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={audios}
        keyExtractor={(item) => item.id}
        contentContainerStyle={audios.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <Text style={styles.emptyText}>Nenhuma gravação ainda.{'\n'}Vá para a aba Gravar.</Text>
        }
        renderItem={({ item }) => {
          const st = STATUS_LABEL[item.status] ?? STATUS_LABEL.PENDING;
          const isPlaying = playingId === item.id;
          const isAudited = !!item.transcription?.auditedAt;

          return (
            <View style={[styles.card, isAudited && styles.cardAudited]}>
              <TouchableOpacity
                style={[styles.playBtn, isPlaying && styles.playBtnActive]}
                onPress={() => togglePlay(item)}
              >
                <Text style={[styles.playIcon, isPlaying && styles.playIconActive]}>
                  {isPlaying ? '⏹' : '▶'}
                </Text>
              </TouchableOpacity>

              <View style={styles.info}>
                <Text style={styles.date}>{formatDate(item.createdAt)}</Text>
                <View style={styles.badges}>
                  <Text style={[styles.statusText, { color: st.color }]}>{st.text}</Text>
                  {item.durationSeconds != null && (
                    <Text style={styles.duration}>{fmtDuration(item.durationSeconds)}</Text>
                  )}
                  {isAudited && (
                    <View style={styles.auditedBadge}>
                      <Text style={styles.auditedText}>Auditado</Text>
                    </View>
                  )}
                </View>
              </View>

              <View style={styles.cardActions}>
                {item.status === 'TRANSCRIBED' && (
                  <TouchableOpacity style={styles.viewBtn} onPress={() => setTranscriptionAudioId(item.id)}>
                    <Text style={styles.viewBtnText}>Ver</Text>
                  </TouchableOpacity>
                )}
                {isAudited ? (
                  <TouchableOpacity style={styles.hideBtn} onPress={() => handleHide(item)}>
                    <Text style={styles.hideBtnText}>Ocultar</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)}>
                    <Text style={styles.deleteIcon}>🗑</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        }}
      />

      {transcriptionAudioId && (
        <TranscriptionViewer audioId={transcriptionAudioId} onClose={() => setTranscriptionAudioId(null)} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: 60 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  title: { fontSize: 24, fontWeight: 'bold', color: '#111' },
  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#DDD',
  },
  toggleText: { fontSize: 12, color: '#666' },
  list: { paddingHorizontal: 16, paddingBottom: 32, gap: 10 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { textAlign: 'center', color: '#999', fontSize: 15, lineHeight: 24 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#F9F9F9',
    borderWidth: 1,
    borderColor: '#EFEFEF',
  },
  cardAudited: {
    borderColor: 'rgba(139,92,246,0.25)',
    backgroundColor: 'rgba(139,92,246,0.04)',
  },
  playBtn: {
    width: 44, height: 44, borderRadius: 22,
    borderWidth: 2, borderColor: '#2563EB',
    justifyContent: 'center', alignItems: 'center',
  },
  playBtnActive: { backgroundColor: '#2563EB' },
  playIcon: { fontSize: 14, color: '#2563EB' },
  playIconActive: { color: '#fff' },
  info: { flex: 1, gap: 4 },
  date: { fontSize: 14, fontWeight: '600', color: '#222' },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusText: { fontSize: 12, fontWeight: '500' },
  duration: { fontSize: 12, fontWeight: '500', color: '#6B7280' },
  auditedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: 'rgba(139,92,246,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(139,92,246,0.3)',
  },
  auditedText: { fontSize: 11, fontWeight: '600', color: '#8B5CF6' },
  cardActions: { flexDirection: 'column', alignItems: 'flex-end', gap: 6 },
  viewBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2563EB',
  },
  viewBtnText: { fontSize: 12, color: '#2563EB', fontWeight: '600' },
  deleteBtn: { padding: 8 },
  deleteIcon: { fontSize: 18 },
  hideBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DDD',
  },
  hideBtnText: { fontSize: 12, color: '#999' },
});
