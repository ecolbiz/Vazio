import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export default function SuperAdminSettings({ token }) {
  const [settings, setSettings] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [companyConfigs, setCompanyConfigs] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingProvider, setSavingProvider] = useState(false);
  const [providerMsg, setProviderMsg] = useState('');

  useEffect(() => {
    Promise.all([
      apiFetch('/settings', { token }).then((r) => r?.json()),
      apiFetch('/super-admin/companies', { token }).then((r) => r?.json()),
    ]).then(([s, c]) => {
      if (s && !s.error) setSettings(s);
      if (Array.isArray(c)) setCompanies(c);
      setLoading(false);
    });
  }, []);

  async function handleProviderChange(provider) {
    setSavingProvider(true);
    setProviderMsg('');
    const res = await apiFetch('/settings/provider', {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider }),
    });
    if (res && res.ok) {
      const data = await res.json();
      setSettings((s) => ({ ...s, provider: data.provider }));
      setProviderMsg('Salvo.');
      setTimeout(() => setProviderMsg(''), 2000);
    }
    setSavingProvider(false);
  }

  async function loadCompanyConfig(companyId) {
    if (companyConfigs[companyId]) return;
    const res = await apiFetch(`/super-admin/companies/${companyId}/config`, { token });
    if (res && res.ok) {
      const data = await res.json();
      setCompanyConfigs((prev) => ({ ...prev, [companyId]: data }));
    }
  }

  async function patchCompanyConfig(companyId, patch) {
    const res = await apiFetch(`/super-admin/companies/${companyId}/config`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res && res.ok) {
      const data = await res.json();
      setCompanyConfigs((prev) => ({ ...prev, [companyId]: data }));
    }
    return res;
  }

  if (loading) return <div style={s.empty}>Carregando...</div>;

  return (
    <div style={s.page}>
      <h2 style={s.heading}>Configurações da plataforma</h2>

      {/* Platform provider */}
      <div style={s.section}>
        <span style={s.sectionTitle}>Provedor global de transcrição e normalização</span>
        <div style={s.providerRow}>
          {['groq', 'openai'].map((p) => (
            <button
              key={p}
              style={{ ...s.providerBtn, ...(settings?.provider === p ? s.providerBtnActive : {}) }}
              onClick={() => handleProviderChange(p)}
              disabled={savingProvider || settings?.provider === p}
            >
              {p === 'groq' ? 'Groq' : 'OpenAI'}
            </button>
          ))}
          {providerMsg && <span style={s.savedMsg}>{providerMsg}</span>}
        </div>
        <div style={s.providerDetail}>
          <ProviderRow name="Groq" active={settings?.provider === 'groq'} hasKey={settings?.groqKeySet}
            models="Transcrição: whisper-large-v3-turbo · Normalização: llama-3.3-70b-versatile" />
          <ProviderRow name="OpenAI" active={settings?.provider === 'openai'} hasKey={settings?.openaiKeySet}
            models="Transcrição: whisper-1 · Normalização: gpt-4o-mini" />
        </div>
      </div>

      {/* API Keys status */}
      <div style={s.section}>
        <span style={s.sectionTitle}>Chaves de API globais</span>
        <div style={s.keyGrid}>
          <KeyRow label="GROQ_API_KEY" set={settings?.groqKeySet} />
          <KeyRow label="OPENAI_API_KEY" set={settings?.openaiKeySet} />
        </div>
        <p style={s.keyNote}>
          Para atualizar as chaves globais, edite <code style={s.code}>api/.env</code> e reinicie o servidor.
        </p>
      </div>

      {/* Per-company config */}
      <div style={s.section}>
        <span style={s.sectionTitle}>Configuração por empresa</span>
        <div style={s.companyConfigList}>
          {companies.map((c) => (
            <CompanyConfigRow
              key={c.id}
              company={c}
              config={companyConfigs[c.id]}
              onExpand={() => loadCompanyConfig(c.id)}
              onPatch={(patch) => patchCompanyConfig(c.id, patch)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function CompanyConfigRow({ company, config, onExpand, onPatch }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState('');
  const [savedMsg, setSavedMsg] = useState('');
  const [groqInput, setGroqInput] = useState('');
  const [openaiInput, setOpenaiInput] = useState('');
  const [showGroqInput, setShowGroqInput] = useState(false);
  const [showOpenaiInput, setShowOpenaiInput] = useState(false);

  function toggle() {
    if (!open) onExpand();
    setOpen((v) => !v);
  }

  async function handleMode(mode) {
    setSaving('mode');
    await onPatch({ providerMode: mode });
    setSaving('');
    flash();
  }

  async function handleProvider(provider) {
    setSaving('provider');
    await onPatch({ transcriptionProvider: provider });
    setSaving('');
    flash();
  }

  async function saveKey(field, value, clearFn) {
    if (!value.trim()) return;
    setSaving(field);
    await onPatch({ [field]: value.trim() });
    setSaving('');
    clearFn('');
    field === 'groqKey' ? setShowGroqInput(false) : setShowOpenaiInput(false);
    flash();
  }

  async function clearKey(field) {
    setSaving(field);
    await onPatch({ [field]: null });
    setSaving('');
    flash();
  }

  function flash() {
    setSavedMsg('Salvo.');
    setTimeout(() => setSavedMsg(''), 2000);
  }

  const cfg = config;

  return (
    <div style={ccSt.card}>
      <button style={ccSt.header} onClick={toggle}>
        <span style={ccSt.companyName}>{company.name}</span>
        <div style={ccSt.headerRight}>
          {cfg && (
            <span style={{ ...ccSt.modeBadge, ...(cfg.providerMode === 'own' ? ccSt.modeBadgeOwn : {}) }}>
              {cfg.providerMode === 'own' ? 'Provedor próprio' : 'Plataforma'}
            </span>
          )}
          <span style={ccSt.chevron}>{open ? '▲' : '▼'}</span>
        </div>
      </button>

      {open && (
        <div style={ccSt.body}>
          {!cfg ? (
            <span style={{ fontSize: 13, color: 'var(--text)' }}>Carregando...</span>
          ) : (
            <>
              {savedMsg && <span style={ccSt.savedMsg}>{savedMsg}</span>}

              {/* Mode toggle */}
              <div style={ccSt.row}>
                <span style={ccSt.label}>Modo</span>
                <div style={ccSt.btnGroup}>
                  {[['platform', 'Plataforma'], ['own', 'Próprio']].map(([val, label]) => (
                    <button
                      key={val}
                      style={{ ...ccSt.modeBtn, ...(cfg.providerMode === val ? ccSt.modeBtnActive : {}) }}
                      onClick={() => handleMode(val)}
                      disabled={saving === 'mode' || cfg.providerMode === val}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {cfg.providerMode === 'own' && (
                <>
                  {/* Provider */}
                  <div style={ccSt.row}>
                    <span style={ccSt.label}>Provedor</span>
                    <div style={ccSt.btnGroup}>
                      {[['groq', 'Groq'], ['openai', 'OpenAI']].map(([val, label]) => (
                        <button
                          key={val}
                          style={{ ...ccSt.modeBtn, ...(cfg.transcriptionProvider === val ? ccSt.modeBtnActive : {}) }}
                          onClick={() => handleProvider(val)}
                          disabled={saving === 'provider' || cfg.transcriptionProvider === val}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Groq key */}
                  <div style={ccSt.keyRow}>
                    <span style={ccSt.label}>Chave Groq</span>
                    <span style={{ ...ccSt.keyStatus, color: cfg.groqKeySet ? '#22c55e' : '#ef4444' }}>
                      {cfg.groqKeySet ? '✓ Configurada' : '✗ Não configurada'}
                    </span>
                    {!showGroqInput ? (
                      <div style={ccSt.keyActions}>
                        <button style={ccSt.setKeyBtn} onClick={() => setShowGroqInput(true)}>
                          {cfg.groqKeySet ? 'Alterar' : 'Definir'}
                        </button>
                        {cfg.groqKeySet && (
                          <button style={ccSt.clearKeyBtn} onClick={() => clearKey('groqKey')} disabled={saving === 'groqKey'}>
                            Remover
                          </button>
                        )}
                      </div>
                    ) : (
                      <div style={ccSt.keyInputRow}>
                        <input
                          style={ccSt.keyInput}
                          type="password"
                          value={groqInput}
                          onChange={(e) => setGroqInput(e.target.value)}
                          placeholder="gsk_..."
                          autoFocus
                        />
                        <button style={ccSt.saveKeyBtn} onClick={() => saveKey('groqKey', groqInput, setGroqInput)} disabled={saving === 'groqKey'}>
                          Salvar
                        </button>
                        <button style={ccSt.cancelKeyBtn} onClick={() => { setShowGroqInput(false); setGroqInput(''); }}>
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>

                  {/* OpenAI key */}
                  <div style={ccSt.keyRow}>
                    <span style={ccSt.label}>Chave OpenAI</span>
                    <span style={{ ...ccSt.keyStatus, color: cfg.openaiKeySet ? '#22c55e' : '#ef4444' }}>
                      {cfg.openaiKeySet ? '✓ Configurada' : '✗ Não configurada'}
                    </span>
                    {!showOpenaiInput ? (
                      <div style={ccSt.keyActions}>
                        <button style={ccSt.setKeyBtn} onClick={() => setShowOpenaiInput(true)}>
                          {cfg.openaiKeySet ? 'Alterar' : 'Definir'}
                        </button>
                        {cfg.openaiKeySet && (
                          <button style={ccSt.clearKeyBtn} onClick={() => clearKey('openaiKey')} disabled={saving === 'openaiKey'}>
                            Remover
                          </button>
                        )}
                      </div>
                    ) : (
                      <div style={ccSt.keyInputRow}>
                        <input
                          style={ccSt.keyInput}
                          type="password"
                          value={openaiInput}
                          onChange={(e) => setOpenaiInput(e.target.value)}
                          placeholder="sk-..."
                          autoFocus
                        />
                        <button style={ccSt.saveKeyBtn} onClick={() => saveKey('openaiKey', openaiInput, setOpenaiInput)} disabled={saving === 'openaiKey'}>
                          Salvar
                        </button>
                        <button style={ccSt.cancelKeyBtn} onClick={() => { setShowOpenaiInput(false); setOpenaiInput(''); }}>
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ProviderRow({ name, active, hasKey, models }) {
  return (
    <div style={{ ...provSt.row, ...(active ? provSt.rowActive : {}) }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ ...provSt.name, ...(active ? { color: 'var(--accent)' } : {}) }}>{name}</span>
        {active && <span style={provSt.activeBadge}>Em uso</span>}
      </div>
      <span style={provSt.models}>{models}</span>
      <span style={{ ...provSt.keyStatus, color: hasKey ? '#22c55e' : '#ef4444' }}>
        {hasKey ? '✓ Chave configurada' : '✗ Chave não configurada'}
      </span>
    </div>
  );
}

function KeyRow({ label, set }) {
  return (
    <div style={keySt.row}>
      <code style={keySt.label}>{label}</code>
      <span style={{ ...keySt.status, color: set ? '#22c55e' : '#ef4444' }}>
        {set ? '✓ Configurada' : '✗ Não configurada'}
      </span>
    </div>
  );
}

const s = {
  page: { padding: '32px', display: 'flex', flexDirection: 'column', gap: 28, textAlign: 'left', maxWidth: 860 },
  heading: { margin: 0, fontSize: 28, fontWeight: 600, color: 'var(--text-h)' },
  empty: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 64, color: 'var(--text)', fontSize: 14 },
  section: { display: 'flex', flexDirection: 'column', gap: 14, padding: '20px 24px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' },
  sectionTitle: { fontSize: 12, fontWeight: 700, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.5px' },
  providerRow: { display: 'flex', alignItems: 'center', gap: 8 },
  providerBtn: { padding: '7px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 14, cursor: 'pointer' },
  providerBtnActive: { background: 'var(--accent)', color: '#fff', border: 'none', fontWeight: 600 },
  providerDetail: { display: 'flex', flexDirection: 'column', gap: 8 },
  savedMsg: { fontSize: 13, color: '#22c55e', fontWeight: 600 },
  keyGrid: { display: 'flex', flexDirection: 'column', gap: 8 },
  keyNote: { margin: 0, fontSize: 12, color: 'var(--text)', lineHeight: '160%' },
  code: { fontFamily: 'var(--mono)', background: 'var(--code-bg)', padding: '1px 6px', borderRadius: 4, fontSize: 12 },
  companyConfigList: { display: 'flex', flexDirection: 'column', gap: 8 },
};

const provSt = {
  row: { display: 'flex', flexDirection: 'column', gap: 4, padding: '12px 14px', borderRadius: 8, border: '1px solid var(--border)' },
  rowActive: { borderColor: 'var(--accent)', background: 'var(--accent-bg)' },
  name: { fontWeight: 700, fontSize: 15, color: 'var(--text-h)' },
  activeBadge: { fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'var(--accent)', color: '#fff' },
  models: { fontSize: 12, color: 'var(--text)' },
  keyStatus: { fontSize: 12, fontWeight: 600 },
};

const keySt = {
  row: { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--code-bg)' },
  label: { fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--text-h)', flex: 1 },
  status: { fontSize: 12, fontWeight: 600 },
};

const ccSt = {
  card: { borderRadius: 10, border: '1px solid var(--border)', overflow: 'hidden' },
  header: { width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', background: 'var(--code-bg)', border: 'none', cursor: 'pointer', textAlign: 'left' },
  headerRight: { display: 'flex', alignItems: 'center', gap: 10 },
  companyName: { fontWeight: 700, fontSize: 14, color: 'var(--text-h)' },
  modeBadge: { fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, border: '1px solid var(--border)', color: 'var(--text)', background: 'none' },
  modeBadgeOwn: { borderColor: 'var(--accent)', color: 'var(--accent)', background: 'var(--accent-bg)' },
  chevron: { fontSize: 10, color: 'var(--text)' },
  body: { padding: '16px', display: 'flex', flexDirection: 'column', gap: 12, background: 'var(--bg)' },
  savedMsg: { fontSize: 13, color: '#22c55e', fontWeight: 600 },
  row: { display: 'flex', alignItems: 'center', gap: 12 },
  keyRow: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  label: { fontSize: 13, color: 'var(--text)', width: 110, flexShrink: 0, fontWeight: 500 },
  btnGroup: { display: 'flex', gap: 6 },
  modeBtn: { padding: '5px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' },
  modeBtnActive: { background: 'var(--accent)', color: '#fff', border: 'none', fontWeight: 600 },
  keyStatus: { fontSize: 12, fontWeight: 600, minWidth: 110 },
  keyActions: { display: 'flex', gap: 6 },
  setKeyBtn: { padding: '4px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 12, cursor: 'pointer' },
  clearKeyBtn: { padding: '4px 12px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.3)', background: 'none', color: '#ef4444', fontSize: 12, cursor: 'pointer' },
  keyInputRow: { display: 'flex', alignItems: 'center', gap: 6, flex: 1 },
  keyInput: { flex: 1, padding: '5px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13, fontFamily: 'var(--mono)' },
  saveKeyBtn: { padding: '4px 12px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 600 },
  cancelKeyBtn: { padding: '4px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 12, cursor: 'pointer' },
};
