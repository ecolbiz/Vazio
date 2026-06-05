import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { BASE_URL } from '@/lib/api';
import { getToken } from '@/lib/auth';
import { getSessions, removeSession, updateSession, WorkSession } from '@/lib/sessions';

type AudioItem = { id: string; createdAt: string; status: string };

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fmtDuration(startIso: string, endIso: string) {
  const secs = Math.floor((new Date(endIso).getTime() - new Date(startIso).getTime()) / 1000);
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

const STATUS_PT: Record<string, string> = {
  TRANSCRIBED: 'Transcrito',
  PENDING: 'Pendente',
  FAILED: 'Falhou',
};

export default function SessionsScreen() {
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [editingTicket, setEditingTicket] = useState<string | null>(null);
  const [ticketInput, setTicketInput] = useState('');

  const [audioModal, setAudioModal] = useState<string | null>(null);
  const [audios, setAudios] = useState<AudioItem[]>([]);
  const [audiosLoading, setAudiosLoading] = useState(false);

  async function load() {
    setSessions(await getSessions());
  }

  useFocusEffect(useCallback(() => { load(); }, []));

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function handleDelete(id: string) {
    Alert.alert('Remover', 'Remover este registro de jornada?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover', style: 'destructive',
        onPress: async () => {
          await removeSession(id);
          setSessions((p) => p.filter((s) => s.id !== id));
        },
      },
    ]);
  }

  async function saveTicket(id: string) {
    const val = ticketInput.trim() || undefined;
    await updateSession(id, { ticketRef: val });
    setSessions((p) => p.map((s) => (s.id === id ? { ...s, ticketRef: val } : s)));
    setEditingTicket(null);
  }

  async function openAudioPicker(sessionId: string) {
    setAudiosLoading(true);
    setAudioModal(sessionId);
    try {
      const token = await getToken();
      const res = await fetch(`${BASE_URL}/audios/mine`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) setAudios(await res.json());
    } catch {}
    setAudiosLoading(false);
  }

  async function linkAudio(sessionId: string, audio: AudioItem) {
    const session = sessions.find((s) => s.id === sessionId);
    await updateSession(sessionId, { audioId: audio.id, audioDate: audio.createdAt });
    setSessions((p) => p.map((s) => (s.id === sessionId ? { ...s, audioId: audio.id, audioDate: audio.createdAt } : s)));
    setAudioModal(null);
    if (session) {
      try {
        const token = await getToken();
        await fetch(`${BASE_URL}/audios/${audio.id}/session`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionStartedAt: session.startedAt, sessionEndedAt: session.endedAt }),
        });
      } catch {}
    }
  }

  async function unlinkAudio(sessionId: string) {
    await updateSession(sessionId, { audioId: undefined, audioDate: undefined });
    setSessions((p) => p.map((s) => (s.id === sessionId ? { ...s, audioId: undefined, audioDate: undefined } : s)));
  }

  return (
    <View style={st.container}>
      <View style={st.header}>
        <Text style={st.title}>Registros</Text>
      </View>

      <FlatList
        data={sessions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={sessions.length === 0 ? st.emptyContainer : st.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <Text style={st.emptyText}>Nenhum registro ainda.{'\n'}Use "Iniciar jornada" na aba Gravar.</Text>
        }
        renderItem={({ item }) => (
          <View style={st.card}>
            {/* Date + delete */}
            <View style={st.cardTop}>
              <Text style={st.cardDate}>{fmtDate(item.startedAt)}</Text>
              <TouchableOpacity onPress={() => handleDelete(item.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={st.deleteIcon}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Times + duration */}
            <View style={st.timesRow}>
              <Text style={st.times}>
                {fmtTime(item.startedAt)} → {fmtTime(item.endedAt)}
              </Text>
              <View style={st.durationBadge}>
                <Text style={st.durationText}>{fmtDuration(item.startedAt, item.endedAt)}</Text>
              </View>
            </View>

            {/* Ticket */}
            {editingTicket === item.id ? (
              <View style={st.editRow}>
                <TextInput
                  style={st.ticketInput}
                  value={ticketInput}
                  onChangeText={setTicketInput}
                  placeholder="Nº ticket / referência"
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={() => saveTicket(item.id)}
                />
                <TouchableOpacity style={st.okBtn} onPress={() => saveTicket(item.id)}>
                  <Text style={st.okBtnText}>OK</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setEditingTicket(null)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={st.cancelText}>✕</Text>
                </TouchableOpacity>
              </View>
            ) : item.ticketRef ? (
              <TouchableOpacity
                style={st.ticketBadge}
                onPress={() => { setEditingTicket(item.id); setTicketInput(item.ticketRef || ''); }}
              >
                <Text style={st.ticketBadgeLabel}>Ticket</Text>
                <Text style={st.ticketBadgeValue}>{item.ticketRef}</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={st.addBtn}
                onPress={() => { setEditingTicket(item.id); setTicketInput(''); }}
              >
                <Text style={st.addBtnText}>+ Ticket</Text>
              </TouchableOpacity>
            )}

            {/* Audio link */}
            {item.audioId ? (
              <View style={st.audioLinked}>
                <Text style={st.audioLinkedText}>
                  🎙 {item.audioDate ? `${fmtDate(item.audioDate)} ${fmtTime(item.audioDate)}` : 'Áudio vinculado'}
                </Text>
                <TouchableOpacity onPress={() => unlinkAudio(item.id)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Text style={st.unlinkText}>✕</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity style={st.addBtn} onPress={() => openAudioPicker(item.id)}>
                <Text style={st.addBtnText}>+ Vincular áudio</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      />

      {/* Audio picker modal */}
      <Modal visible={!!audioModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAudioModal(null)}>
        <View style={st.modal}>
          <View style={st.modalHeader}>
            <Text style={st.modalTitle}>Selecionar áudio</Text>
            <TouchableOpacity onPress={() => setAudioModal(null)}>
              <Text style={st.modalClose}>Cancelar</Text>
            </TouchableOpacity>
          </View>
          {audiosLoading ? (
            <View style={st.emptyContainer}>
              <Text style={st.emptyText}>Carregando...</Text>
            </View>
          ) : (
            <FlatList
              data={audios}
              keyExtractor={(a) => a.id}
              contentContainerStyle={audios.length === 0 ? st.emptyContainer : st.modalList}
              ListEmptyComponent={<Text style={st.emptyText}>Nenhum áudio disponível.</Text>}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={st.audioPickerItem}
                  onPress={() => audioModal && linkAudio(audioModal, item)}
                >
                  <View style={st.audioPickerInfo}>
                    <Text style={st.audioPickerDate}>
                      {fmtDate(item.createdAt)} {fmtTime(item.createdAt)}
                    </Text>
                    <Text style={st.audioPickerStatus}>{STATUS_PT[item.status] ?? item.status}</Text>
                  </View>
                  <Text style={st.audioPickerArrow}>›</Text>
                </TouchableOpacity>
              )}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff', paddingTop: 60 },
  header: { paddingHorizontal: 20, marginBottom: 16 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#111' },
  list: { paddingHorizontal: 16, paddingBottom: 32 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  emptyText: { textAlign: 'center', color: '#999', fontSize: 15, lineHeight: 24 },

  card: {
    borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14,
    backgroundColor: '#F9FAFB', padding: 14, marginBottom: 10, gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardDate: { fontSize: 13, fontWeight: '600', color: '#6B7280' },
  deleteIcon: { fontSize: 14, color: '#D1D5DB', fontWeight: '600' },

  timesRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  times: { fontSize: 18, fontWeight: '700', color: '#111' },
  durationBadge: { backgroundColor: '#EEF2FF', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20 },
  durationText: { fontSize: 13, fontWeight: '600', color: '#4F46E5' },

  editRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ticketInput: {
    flex: 1, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8,
    borderWidth: 1, borderColor: '#D1D5DB', backgroundColor: '#fff',
    fontSize: 14, color: '#111',
  },
  okBtn: { backgroundColor: '#2563EB', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8 },
  okBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  cancelText: { fontSize: 16, color: '#9CA3AF', paddingHorizontal: 4 },

  ticketBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#FEF3C7', paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 8, alignSelf: 'flex-start',
  },
  ticketBadgeLabel: { fontSize: 10, fontWeight: '700', color: '#92400E', textTransform: 'uppercase' },
  ticketBadgeValue: { fontSize: 13, fontWeight: '600', color: '#92400E' },

  addBtn: {
    alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, borderWidth: 1, borderColor: '#D1D5DB', borderStyle: 'dashed',
  },
  addBtnText: { fontSize: 13, color: '#9CA3AF' },

  audioLinked: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#F0FDF4', paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 8, borderWidth: 1, borderColor: '#BBF7D0',
  },
  audioLinkedText: { fontSize: 13, color: '#166534', fontWeight: '500' },
  unlinkText: { fontSize: 14, color: '#86EFAC', fontWeight: '600' },

  modal: { flex: 1, backgroundColor: '#fff' },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: '#F3F4F6',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#111' },
  modalClose: { fontSize: 16, color: '#2563EB' },
  modalList: { padding: 16 },

  audioPickerItem: {
    flexDirection: 'row', alignItems: 'center', padding: 14,
    borderRadius: 10, backgroundColor: '#F9FAFB',
    borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 8,
  },
  audioPickerInfo: { flex: 1 },
  audioPickerDate: { fontSize: 15, fontWeight: '600', color: '#111' },
  audioPickerStatus: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  audioPickerArrow: { fontSize: 22, color: '#D1D5DB' },
});
