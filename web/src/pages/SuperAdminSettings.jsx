import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

export default function SuperAdminSettings({ token }) {
  const [providers, setProviders] = useState([]);
  const [settings, setSettings] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [companyConfigs, setCompanyConfigs] = useState({});
  const [loading, setLoading] = useState(true);
  const [globalMsg, setGlobalMsg] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch('/super-admin/providers', { token }).then((r) => r?.json()),
      apiFetch('/settings', { token }).then((r) => r?.json()),
      apiFetch('/super-admin/companies', { token }).then((r) => r?.json()),
    ]).then(([p, s, c]) => {
      if (Array.isArray(p)) setProviders(p);
      if (s && !s.error) setSettings(s);
      if (Array.isArray(c)) setCompanies(c);
      setLoading(false);
    });
  }, []);

  async function handleGlobalProviderChange(provider) {
    const res = await apiFetch('/settings/provider', {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider }),
    });
    if (res && res.ok) {
      const data = await res.json();
      setSettings((s) => ({ ...s, provider: data.provider }));
      flash(setGlobalMsg, 'Salvo.');
    }
  }

  function flash(setter, msg) {
    setter(msg);
    setTimeout(() => setter(''), 2000);
  }

  async function handleUpdateProvider(id, patch) {
    const res = await apiFetch(`/super-admin/providers/${id}`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res && res.ok) {
      const data = await res.json();
      setProviders((p) => p.map((x) => x.id === id ? data : x));
    }
    return res;
  }

  async function handleCreateProvider(data) {
    const res = await apiFetch('/super-admin/providers', {
      token, method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res && res.ok) {
      const created = await res.json();
      setProviders((p) => [...p, created]);
      setShowNewForm(false);
    }
    return res;
  }

  async function handleDeleteProvider(id) {
    if (!window.confirm('Remover este provedor permanentemente?')) return;
    const res = await apiFetch(`/super-admin/providers/${id}`, { token, method: 'DELETE' });
    if (res && res.status === 204) {
      setProviders((p) => p.filter((x) => x.id !== id));
    }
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

      <div style={s.section}>
        <div style={s.sectionHeader}>
          <span style={s.sectionTitle}>Provedores de transcrição</span>
          <button style={s.addBtn} onClick={() => setShowNewForm((v) => !v)}>
            {showNewForm ? 'Cancelar' : '+ Novo provedor'}
          </button>
        </div>

        {showNewForm && (
          <NewProviderForm onSave={handleCreateProvider} />
        )}

        <div style={s.providerList}>
          {providers.length === 0 && !showNewForm && (
            <p style={s.emptyHint}>Nenhum provedor cadastrado.</p>
          )}
          {providers.map((p) => (
            <ProviderEditRow
              key={p.id}
              provider={p}
              onUpdate={(patch) => handleUpdateProvider(p.id, patch)}
              onDelete={() => handleDeleteProvider(p.id)}
            />
          ))}
        </div>
      </div>

      <div style={s.section}>
        <span style={s.sectionTitle}>Provedor padrão da plataforma</span>
        <div style={s.btnRow}>
          {providers.filter((p) => p.enabled).map((p) => (
            <button
              key={p.id}
              style={{ ...s.provBtn, ...(settings?.provider === p.id ? s.provBtnActive : {}) }}
              onClick={() => handleGlobalProviderChange(p.id)}
              disabled={settings?.provider === p.id}
            >
              {p.name}
            </button>
          ))}
          {globalMsg && <span style={s.savedMsg}>{globalMsg}</span>}
        </div>
        <p style={s.hint}>Provedor usado por empresas que não configuraram provedor próprio.</p>
      </div>

      <div style={s.section}>
        <span style={s.sectionTitle}>Configuração por empresa</span>
        <div style={s.companyList}>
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

function ProviderEditRow({ provider, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [keyInput, setKeyInput] = useState('');

  function startEditing() {
    setDraft({
      name: provider.name,
      transcriptionCost: String(provider.transcriptionCostPerMin),
      normCost: String(provider.normalizationCostPer1k),
    });
    setEditing(true);
  }

  function cancelEditing() {
    setEditing(false);
  }

  async function handleSaveFields() {
    setSaving(true);
    await onUpdate({
      name: draft.name,
      transcriptionCostPerMin: Number(draft.transcriptionCost),
      normalizationCostPer1k: Number(draft.normCost),
    });
    setSaving(false);
    setEditing(false);
    flash();
  }

  async function handleToggleEnabled() {
    setSaving(true);
    await onUpdate({ enabled: !provider.enabled });
    setSaving(false);
  }

  async function handleSaveKey() {
    if (!keyInput.trim()) return;
    setSaving(true);
    await onUpdate({ apiKey: keyInput.trim() });
    setSaving(false);
    setKeyInput('');
    setShowKeyInput(false);
    flash();
  }

  async function handleClearKey() {
    setSaving(true);
    await onUpdate({ apiKey: null });
    setSaving(false);
    flash();
  }

  function flash() {
    setSavedMsg('Salvo.');
    setTimeout(() => setSavedMsg(''), 2000);
  }

  return (
    <div style={prSt.card}>
      <div style={prSt.topRow}>
        <span style={prSt.idBadge}>{provider.id}</span>
        {editing ? (
          <input
            style={prSt.nameInput}
            value={draft.name}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          />
        ) : (
          <span style={prSt.name}>{provider.name}</span>
        )}
        <div style={{ flex: 1 }} />
        {savedMsg && <span style={prSt.savedMsg}>{savedMsg}</span>}
        <button
          style={{ ...prSt.statusBtn, ...(provider.enabled ? prSt.statusBtnOn : prSt.statusBtnOff) }}
          onClick={handleToggleEnabled}
          disabled={saving}
        >
          {provider.enabled ? 'Ativo' : 'Inativo'}
        </button>
        {editing ? (
          <>
            <button style={prSt.saveBtn} onClick={handleSaveFields} disabled={saving || !draft.name?.trim()}>
              Salvar
            </button>
            <button style={prSt.cancelBtn} onClick={cancelEditing}>Cancelar</button>
          </>
        ) : (
          <button style={prSt.editBtn} onClick={startEditing}>Editar</button>
        )}
        <button style={prSt.deleteBtn} onClick={onDelete} disabled={saving} title="Remover provedor">✕</button>
      </div>

      {editing && (
        <div style={prSt.costsRow}>
          <label style={prSt.costLabel}>
            Custo transcrição ($/min)
            <input
              style={prSt.costInput}
              type="number"
              step="0.000001"
              min="0"
              value={draft.transcriptionCost}
              onChange={(e) => setDraft((d) => ({ ...d, transcriptionCost: e.target.value }))}
            />
          </label>
          <label style={prSt.costLabel}>
            Custo normalização ($/1k tokens)
            <input
              style={prSt.costInput}
              type="number"
              step="0.000001"
              min="0"
              value={draft.normCost}
              onChange={(e) => setDraft((d) => ({ ...d, normCost: e.target.value }))}
            />
          </label>
        </div>
      )}

      <div style={prSt.keyRow}>
        <span style={prSt.keyLabel}>API Key</span>
        <span style={{ ...prSt.keyStatus, color: provider.apiKeySet ? '#22c55e' : '#f59e0b' }}>
          {provider.apiKeySet ? '✓ Configurada' : '⚠ Não configurada'}
        </span>
        {!showKeyInput ? (
          <div style={prSt.keyActions}>
            <button style={prSt.setKeyBtn} onClick={() => setShowKeyInput(true)}>
              {provider.apiKeySet ? 'Alterar' : 'Definir'}
            </button>
            {provider.apiKeySet && (
              <button style={prSt.clearKeyBtn} onClick={handleClearKey} disabled={saving}>
                Remover
              </button>
            )}
          </div>
        ) : (
          <div style={prSt.keyInputRow}>
            <input
              style={prSt.keyInput}
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Chave de API..."
              autoFocus
            />
            <button style={prSt.saveKeyBtn} onClick={handleSaveKey} disabled={saving || !keyInput.trim()}>
              Salvar
            </button>
            <button style={prSt.cancelKeyBtn} onClick={() => { setShowKeyInput(false); setKeyInput(''); }}>
              Cancelar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function NewProviderForm({ onSave }) {
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [transcriptionCost, setTranscriptionCost] = useState('0');
  const [normCost, setNormCost] = useState('0');
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    if (!id.trim() || !name.trim()) { setError('ID e nome são obrigatórios.'); return; }
    setSaving(true);
    setError('');
    const res = await onSave({
      id: id.trim().toLowerCase(),
      name: name.trim(),
      enabled,
      transcriptionCostPerMin: Number(transcriptionCost),
      normalizationCostPer1k: Number(normCost),
      apiKey: apiKey.trim() || undefined,
    });
    if (res && !res.ok) {
      const data = await res.json();
      setError(data.error || 'Erro ao criar provedor.');
    }
    setSaving(false);
  }

  return (
    <form onSubmit={handleSubmit} style={nfSt.form}>
      <span style={nfSt.title}>Novo provedor</span>
      {error && <p style={nfSt.error}>{error}</p>}
      <div style={nfSt.row}>
        <label style={nfSt.fieldLabel}>
          ID (único, ex: groq)
          <input style={nfSt.input} value={id} onChange={(e) => setId(e.target.value)} placeholder="groq" />
        </label>
        <label style={nfSt.fieldLabel}>
          Nome
          <input style={nfSt.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Groq" />
        </label>
      </div>
      <div style={nfSt.row}>
        <label style={nfSt.fieldLabel}>
          Custo transcrição ($/min)
          <input style={nfSt.input} type="number" step="0.000001" min="0" value={transcriptionCost} onChange={(e) => setTranscriptionCost(e.target.value)} />
        </label>
        <label style={nfSt.fieldLabel}>
          Custo normalização ($/1k tokens)
          <input style={nfSt.input} type="number" step="0.000001" min="0" value={normCost} onChange={(e) => setNormCost(e.target.value)} />
        </label>
      </div>
      <label style={nfSt.fieldLabel}>
        API Key (opcional)
        <input style={nfSt.input} type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Chave de API..." />
      </label>
      <label style={nfSt.checkRow}>
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Ativo
      </label>
      <button style={nfSt.submitBtn} type="submit" disabled={saving || !id.trim() || !name.trim()}>
        Criar provedor
      </button>
    </form>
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

const s = {
  page: { padding: '32px', display: 'flex', flexDirection: 'column', gap: 28, textAlign: 'left', maxWidth: 900 },
  heading: { margin: 0, fontSize: 28, fontWeight: 600, color: 'var(--text-h)' },
  empty: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 64, color: 'var(--text)', fontSize: 14 },
  emptyHint: { margin: 0, fontSize: 13, color: 'var(--text)' },
  section: { display: 'flex', flexDirection: 'column', gap: 12, padding: '20px 24px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' },
  sectionHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 12, fontWeight: 700, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.5px' },
  addBtn: { padding: '6px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' },
  providerList: { display: 'flex', flexDirection: 'column', gap: 8 },
  btnRow: { display: 'flex', alignItems: 'center', gap: 8 },
  provBtn: { padding: '7px 20px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 14, cursor: 'pointer' },
  provBtnActive: { background: 'var(--accent)', color: '#fff', border: 'none', fontWeight: 600 },
  savedMsg: { fontSize: 13, color: '#22c55e', fontWeight: 600 },
  hint: { margin: 0, fontSize: 12, color: 'var(--text)', lineHeight: '160%' },
  companyList: { display: 'flex', flexDirection: 'column', gap: 8 },
};

const prSt = {
  card: { borderRadius: 10, border: '1px solid var(--border)', overflow: 'hidden', display: 'flex', flexDirection: 'column' },
  topRow: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--code-bg)', flexWrap: 'wrap' },
  idBadge: { fontFamily: 'var(--mono)', fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20, background: 'var(--accent-bg)', color: 'var(--accent)', flexShrink: 0 },
  name: { fontSize: 14, fontWeight: 600, color: 'var(--text-h)' },
  nameInput: { flex: 1, minWidth: 120, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 14, fontWeight: 600 },
  statusBtn: { padding: '3px 12px', borderRadius: 20, fontSize: 11, fontWeight: 700, cursor: 'pointer', border: 'none' },
  statusBtnOn: { background: 'rgba(34,197,94,0.15)', color: '#22c55e' },
  statusBtnOff: { background: 'rgba(107,114,128,0.15)', color: 'var(--text)' },
  editBtn: { padding: '4px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 12, cursor: 'pointer' },
  saveBtn: { padding: '4px 12px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 12, cursor: 'pointer', fontWeight: 600 },
  cancelBtn: { padding: '4px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 12, cursor: 'pointer' },
  deleteBtn: { padding: '4px 8px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.3)', background: 'none', color: '#ef4444', fontSize: 12, cursor: 'pointer', marginLeft: 4 },
  savedMsg: { fontSize: 12, color: '#22c55e', fontWeight: 600 },
  costsRow: { display: 'flex', gap: 16, padding: '10px 14px', background: 'var(--bg)', borderTop: '1px solid var(--border)', flexWrap: 'wrap' },
  costLabel: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text)', fontWeight: 500 },
  costInput: { padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13, width: 140 },
  keyRow: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', borderTop: '1px solid var(--border)', flexWrap: 'wrap' },
  keyLabel: { fontSize: 12, color: 'var(--text)', fontWeight: 500, width: 60, flexShrink: 0 },
  keyStatus: { fontSize: 12, fontWeight: 600, minWidth: 110 },
  keyActions: { display: 'flex', gap: 6 },
  setKeyBtn: { padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 11, cursor: 'pointer' },
  clearKeyBtn: { padding: '3px 10px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.3)', background: 'none', color: '#ef4444', fontSize: 11, cursor: 'pointer' },
  keyInputRow: { display: 'flex', alignItems: 'center', gap: 6, flex: 1 },
  keyInput: { flex: 1, padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 12, fontFamily: 'var(--mono)' },
  saveKeyBtn: { padding: '3px 10px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 11, cursor: 'pointer', fontWeight: 600 },
  cancelKeyBtn: { padding: '3px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 11, cursor: 'pointer' },
};

const nfSt = {
  form: { display: 'flex', flexDirection: 'column', gap: 10, padding: '16px 18px', borderRadius: 10, border: '1px dashed var(--border)', background: 'var(--code-bg)' },
  title: { fontSize: 13, fontWeight: 700, color: 'var(--text-h)' },
  error: { margin: 0, fontSize: 12, color: '#ef4444' },
  row: { display: 'flex', gap: 12, flexWrap: 'wrap' },
  fieldLabel: { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11, color: 'var(--text)', fontWeight: 500, flex: 1, minWidth: 140 },
  input: { padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13 },
  checkRow: { display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--text)', cursor: 'pointer', userSelect: 'none' },
  submitBtn: { alignSelf: 'flex-start', padding: '7px 18px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' },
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
