import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

const FIELD_TYPES = ['String', 'Integer', 'Decimal', 'Date', 'Time', 'Datetime', 'Dropdown'];
const AUTH_TYPES = [
  { value: 'none', label: 'Sem autenticação' },
  { value: 'bearer', label: 'Bearer Token' },
  { value: 'basic', label: 'Basic (usuário/senha)' },
  { value: 'apikey', label: 'API Key (header)' },
];
const HTTP_METHODS = ['POST', 'PUT', 'PATCH'];

function emptyWebhook() {
  return { url: '', method: 'POST', authType: 'none', authToken: '', authUser: '', authPass: '', authHeader: 'X-API-Key', authKey: '', extraHeaders: '{}', bodyTemplate: '{}' };
}

function WebhookEditor({ webhook, onChange, keywords }) {
  const enabled = !!webhook;
  const w = webhook || emptyWebhook();
  const fieldTokens = keywords.filter((k) => k.name).map((k) => `{{${k.name}}}`).join(', ');
  const metaTokens = '{{__audioId__}}, {{__recordedAt__}}, {{__recordedBy__}}, {{__auditedAt__}}, {{__auditedBy__}}';
  function upd(field, value) { onChange({ ...w, [field]: value }); }

  return (
    <div style={whStyles.container}>
      <label style={whStyles.toggleRow}>
        <input type="checkbox" checked={enabled} onChange={(e) => onChange(e.target.checked ? emptyWebhook() : null)} />
        <span style={whStyles.toggleLabel}>Enviar para sistema externo ao auditar</span>
      </label>
      {enabled && (
        <div style={whStyles.fields}>
          <div style={whStyles.row}>
            <span style={whStyles.label}>URL</span>
            <input style={whStyles.input} value={w.url} onChange={(e) => upd('url', e.target.value)} placeholder="https://api.sistema.com/endpoint" />
          </div>
          <div style={whStyles.row}>
            <span style={whStyles.label}>Método</span>
            <select style={whStyles.select} value={w.method} onChange={(e) => upd('method', e.target.value)}>
              {HTTP_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div style={whStyles.row}>
            <span style={whStyles.label}>Autenticação</span>
            <select style={whStyles.select} value={w.authType} onChange={(e) => upd('authType', e.target.value)}>
              {AUTH_TYPES.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
          </div>
          {w.authType === 'bearer' && (
            <div style={whStyles.row}>
              <span style={whStyles.label}>Token</span>
              <input style={whStyles.input} type="password" value={w.authToken} onChange={(e) => upd('authToken', e.target.value)} placeholder="••••••••" />
            </div>
          )}
          {w.authType === 'basic' && (<>
            <div style={whStyles.row}>
              <span style={whStyles.label}>Usuário</span>
              <input style={whStyles.input} value={w.authUser} onChange={(e) => upd('authUser', e.target.value)} />
            </div>
            <div style={whStyles.row}>
              <span style={whStyles.label}>Senha</span>
              <input style={whStyles.input} type="password" value={w.authPass} onChange={(e) => upd('authPass', e.target.value)} placeholder="••••••••" />
            </div>
          </>)}
          {w.authType === 'apikey' && (<>
            <div style={whStyles.row}>
              <span style={whStyles.label}>Header</span>
              <input style={whStyles.input} value={w.authHeader} onChange={(e) => upd('authHeader', e.target.value)} placeholder="X-API-Key" />
            </div>
            <div style={whStyles.row}>
              <span style={whStyles.label}>Valor</span>
              <input style={whStyles.input} type="password" value={w.authKey} onChange={(e) => upd('authKey', e.target.value)} placeholder="••••••••" />
            </div>
          </>)}
          <div style={whStyles.rowTop}>
            <span style={whStyles.label}>Headers extras</span>
            <textarea style={whStyles.textarea} rows={2} value={w.extraHeaders} onChange={(e) => upd('extraHeaders', e.target.value)} placeholder={'{"X-Custom": "valor"}'} />
          </div>
          <div style={whStyles.rowTop}>
            <span style={whStyles.label}>Body (JSON)</span>
            <textarea style={whStyles.textarea} rows={5} value={w.bodyTemplate} onChange={(e) => upd('bodyTemplate', e.target.value)} placeholder={'{\n  "campo": "{{NOME_CAMPO}}"\n}'} />
            <span style={whStyles.hint2}>Campos CPC: <code style={whStyles.code2}>{fieldTokens || '(nenhum ainda)'}</code></span>
            <span style={whStyles.hint2}>Metadados: <code style={whStyles.code2}>{metaTokens}</code></span>
          </div>
        </div>
      )}
    </div>
  );
}

const whStyles = {
  container: { display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--code-bg)' },
  toggleRow: { display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none' },
  toggleLabel: { fontSize: 13, fontWeight: 600, color: 'var(--text-h)' },
  fields: { display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 },
  row: { display: 'flex', alignItems: 'center', gap: 8 },
  rowTop: { display: 'flex', flexDirection: 'column', gap: 4 },
  label: { fontSize: 12, color: 'var(--text)', width: 90, flexShrink: 0, fontWeight: 500 },
  input: { flex: 1, padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13 },
  select: { padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13 },
  textarea: { padding: '8px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 12, fontFamily: 'var(--mono)', resize: 'vertical' },
  hint2: { fontSize: 11, color: 'var(--text)' },
  code2: { fontSize: 11, fontFamily: 'var(--mono)', color: 'var(--accent)' },
};
const TYPE_HINTS = {
  String: 'texto livre',
  Integer: 'número inteiro',
  Decimal: 'número decimal',
  Date: 'máscara',
  Time: 'máscara',
  Datetime: 'máscara',
  Dropdown: 'lista de opções',
};

const DEFAULT_MASK = { Date: 'DD/MM/AAAA', Time: 'HH:MM', Datetime: 'DD/MM/AAAA HH:MM' };
const MASK_TYPES = ['Date', 'Time', 'Datetime'];

const DROPDOWN_PLACEHOLDER = `["Sim", "Não"]\nou com ID:\n[{"id":"S","label":"Sim"},\n {"id":"N","label":"Não"}]`;

function emptyKeyword() {
  return { name: '', type: 'String' };
}

function KeywordEditor({ keywords, onChange }) {
  function update(i, field, value) {
    const next = keywords.map((k, j) => j === i ? { ...k, [field]: value } : k);
    onChange(next);
  }
  function remove(i) { onChange(keywords.filter((_, j) => j !== i)); }
  function add() { onChange([...keywords, emptyKeyword()]); }

  return (
    <div style={kwStyles.container}>
      {keywords.length === 0 && (
        <p style={{ margin: 0, fontSize: 13, color: 'var(--text)' }}>Nenhum campo. Clique em "+ Campo" para adicionar.</p>
      )}
      {keywords.map((kw, i) => (
        <div key={i} style={kwStyles.fieldBlock}>
          <div style={kwStyles.row}>
            <input
              style={kwStyles.nameInput}
              value={kw.name}
              onChange={(e) => update(i, 'name', e.target.value.toUpperCase())}
              placeholder="NOME"
            />
            <select
              style={kwStyles.typeSelect}
              value={kw.type}
              onChange={(e) => update(i, 'type', e.target.value)}
            >
              {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            {kw.type === 'Decimal' && (
              <input
                style={kwStyles.decimalsInput}
                type="number"
                min={0}
                max={10}
                value={kw.decimals ?? 2}
                onChange={(e) => update(i, 'decimals', Number(e.target.value))}
                title="Casas decimais"
              />
            )}
            {MASK_TYPES.includes(kw.type) && (
              <input
                style={kwStyles.maskInput}
                value={kw.mask || ''}
                onChange={(e) => update(i, 'mask', e.target.value)}
                placeholder={DEFAULT_MASK[kw.type]}
                title="Máscara (ex: DD/MM/AAAA)"
              />
            )}
            {!MASK_TYPES.includes(kw.type) && (
              <span style={kwStyles.hint}>{TYPE_HINTS[kw.type]}</span>
            )}
            <button style={kwStyles.removeBtn} onClick={() => remove(i)} title="Remover">✕</button>
          </div>
          {kw.type === 'Dropdown' && (
            <textarea
              style={kwStyles.optionsTextarea}
              rows={3}
              value={Array.isArray(kw.options) ? JSON.stringify(kw.options, null, 2) : (kw.options || '')}
              onChange={(e) => update(i, 'options', e.target.value)}
              placeholder={DROPDOWN_PLACEHOLDER}
              spellCheck={false}
            />
          )}
        </div>
      ))}
      <button style={kwStyles.addBtn} type="button" onClick={add}>+ Campo</button>
    </div>
  );
}

const kwStyles = {
  container: { display: 'flex', flexDirection: 'column', gap: 6 },
  fieldBlock: { display: 'flex', flexDirection: 'column', gap: 4 },
  row: { display: 'flex', alignItems: 'center', gap: 8 },
  optionsTextarea: {
    padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)',
    background: 'var(--bg)', color: 'var(--text-h)', fontSize: 11,
    fontFamily: 'var(--mono)', resize: 'vertical', marginLeft: 118,
  },
  nameInput: {
    width: 110, padding: '6px 10px', borderRadius: 6,
    border: '1px solid var(--border)', background: 'var(--bg)',
    color: 'var(--text-h)', fontSize: 13, fontFamily: 'var(--mono)',
    textTransform: 'uppercase',
  },
  typeSelect: {
    padding: '6px 8px', borderRadius: 6, border: '1px solid var(--border)',
    background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13, cursor: 'pointer',
  },
  decimalsInput: {
    width: 52, padding: '6px 8px', borderRadius: 6,
    border: '1px solid var(--border)', background: 'var(--bg)',
    color: 'var(--text-h)', fontSize: 13, textAlign: 'center',
  },
  maskInput: {
    width: 130, padding: '6px 8px', borderRadius: 6,
    border: '1px solid var(--border)', background: 'var(--bg)',
    color: 'var(--text-h)', fontSize: 12, fontFamily: 'var(--mono)',
  },
  hint: { fontSize: 11, color: 'var(--text)', flex: 1 },
  removeBtn: {
    background: 'none', border: 'none', cursor: 'pointer',
    color: '#ef4444', fontSize: 13, padding: '2px 6px',
  },
  addBtn: {
    alignSelf: 'flex-start', background: 'none', border: '1px dashed var(--border)',
    borderRadius: 6, padding: '5px 12px', cursor: 'pointer',
    color: 'var(--text)', fontSize: 12, marginTop: 2,
  },
};

function KeywordSetsSection({ token, isAdmin }) {
  const [sets, setSets] = useState([]);
  const [newName, setNewName] = useState('');
  const [newKeywords, setNewKeywords] = useState([emptyKeyword()]);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editKeywords, setEditKeywords] = useState([]);
  const [editWebhook, setEditWebhook] = useState(null);
  const [newWebhook, setNewWebhook] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch('/keyword-sets', { token }).then((r) => r?.json()).then((d) => d && setSets(d));
  }, [token]);

  async function handleCreate(e) {
    e.preventDefault();
    const valid = newKeywords.filter((k) => k.name.trim());
    if (!newName || valid.length === 0) return;
    setSaving(true);
    const res = await apiFetch('/keyword-sets', {
      token, method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName, keywords: valid, webhook: newWebhook }),
    });
    if (res) {
      const created = await res.json();
      setSets((s) => [...s, created]);
      setNewName('');
      setNewKeywords([emptyKeyword()]);
      setNewWebhook(null);
    }
    setSaving(false);
  }

  function startEdit(s) {
    setEditingId(s.id);
    setEditName(s.name);
    setEditKeywords(s.keywords.map((k) => ({ ...k })));
    setEditWebhook(s.webhook || null);
  }

  async function handleUpdate(id) {
    const valid = editKeywords.filter((k) => k.name.trim());
    if (!editName || valid.length === 0) return;
    setSaving(true);
    const res = await apiFetch(`/keyword-sets/${id}`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editName, keywords: valid, webhook: editWebhook }),
    });
    if (res) {
      const updated = await res.json();
      setSets((s) => s.map((x) => x.id === id ? updated : x));
      setEditingId(null);
    }
    setSaving(false);
  }

  async function handleDelete(id) {
    if (!window.confirm('Remover este conjunto?')) return;
    const res = await apiFetch(`/keyword-sets/${id}`, { token, method: 'DELETE' });
    if (res) setSets((s) => s.filter((x) => x.id !== id));
  }

  return (
    <div style={styles.block}>
      <span style={styles.blockTitle}>Conjuntos de palavras-chave</span>

      <div style={styles.setsList}>
        {sets.length === 0 && <p style={styles.hint}>Nenhum conjunto criado ainda.</p>}
        {sets.map((s) => (
          <div key={s.id} style={styles.setCard}>
            {editingId === s.id ? (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <input style={styles.input} value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Nome do conjunto" />
                <KeywordEditor keywords={editKeywords} onChange={setEditKeywords} />
                <WebhookEditor webhook={editWebhook} onChange={setEditWebhook} keywords={editKeywords} />
                <div style={{ display: 'flex', gap: 8 }}>
                  <button style={styles.saveSmallBtn} onClick={() => handleUpdate(s.id)} disabled={saving}>Salvar</button>
                  <button style={styles.cancelSmallBtn} onClick={() => setEditingId(null)}>Cancelar</button>
                </div>
              </div>
            ) : (
              <>
                <div style={styles.setInfo}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={styles.setName}>{s.name}</span>
                    {s.webhook?.url && (
                      <span style={styles.webhookBadge} title={`Webhook: ${s.webhook.url}`}>⇒ webhook</span>
                    )}
                  </div>
                  <div style={styles.kwList}>
                    {s.keywords.map((k) => (
                      <span key={k.name} style={styles.kwBadge} title={`${k.type}${k.type === 'Decimal' ? ` (${k.decimals} dec.)` : ''}`}>
                        {k.name}
                        <span style={styles.kwType}>{k.type}</span>
                      </span>
                    ))}
                  </div>
                </div>
                {isAdmin && (
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button style={styles.editSmallBtn} onClick={() => startEdit(s)}>Editar</button>
                    <button style={styles.deleteSmallBtn} onClick={() => handleDelete(s.id)}>✕</button>
                  </div>
                )}
              </>
            )}
          </div>
        ))}
      </div>

      {isAdmin && (
        <form onSubmit={handleCreate} style={styles.createForm}>
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-h)' }}>Novo conjunto</span>
          <input style={styles.input} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Nome (ex: Suporte técnico)" />
          <KeywordEditor keywords={newKeywords} onChange={setNewKeywords} />
          <WebhookEditor webhook={newWebhook} onChange={setNewWebhook} keywords={newKeywords} />
          <button style={styles.createBtn} type="submit" disabled={saving || !newName}>
            + Criar conjunto
          </button>
        </form>
      )}
    </div>
  );
}

function ProviderCard({ id, label, description, active, keySet, onSelect }) {
  return (
    <button
      style={{ ...styles.providerCard, ...(active ? styles.providerCardActive : {}) }}
      onClick={() => onSelect(id)}
    >
      <div style={styles.providerTop}>
        <span style={styles.providerLabel}>{label}</span>
        <span style={{ ...styles.activeBadge, ...(active ? styles.activeBadgeOn : {}) }}>
          {active ? 'Ativo' : 'Inativo'}
        </span>
      </div>
      <p style={styles.providerDesc}>{description}</p>
      <span style={{ ...styles.keyStatus, color: keySet ? '#22c55e' : '#f59e0b' }}>
        {keySet ? '✓ Chave configurada' : '⚠ Chave não configurada'}
      </span>
    </button>
  );
}

function CreditRow({ label, value, color }) {
  return (
    <div style={styles.creditRow}>
      <span style={styles.creditLabel}>{label}</span>
      <span style={{ ...styles.creditValue, color }}>${Number(value).toFixed(2)}</span>
    </div>
  );
}

export default function Settings({ token, user }) {
  const [settings, setSettings] = useState(null);
  const [credits, setCredits] = useState(null);
  const [creditsError, setCreditsError] = useState('');
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [companySaving, setCompanySaving] = useState('');
  const [companySaved, setCompanySaved] = useState('');
  const [showGroqInput, setShowGroqInput] = useState(false);
  const [showOpenaiInput, setShowOpenaiInput] = useState(false);
  const [groqInput, setGroqInput] = useState('');
  const [openaiInput, setOpenaiInput] = useState('');

  useEffect(() => {
    apiFetch('/settings', { token }).then((r) => r?.json()).then((d) => d && setSettings(d));
  }, [token]);

  async function handleSelectProvider(provider) {
    if (settings?.provider === provider || saving) return;
    setSaving(true);
    setSaved(false);
    const res = await apiFetch('/settings/provider', {
      token,
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider }),
    });
    if (!res) return;
    const data = await res.json();
    setSettings((s) => ({ ...s, provider: data.provider }));
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function patchCompany(patch) {
    const res = await apiFetch('/settings/company', {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res && res.ok) {
      const data = await res.json();
      setSettings((s) => ({ ...s, ...data }));
      setCompanySaved('Salvo.');
      setTimeout(() => setCompanySaved(''), 2000);
    }
  }

  async function handleCompanyMode(mode) {
    setCompanySaving('mode');
    await patchCompany({ providerMode: mode });
    setCompanySaving('');
  }

  async function handleCompanyProvider(provider) {
    setCompanySaving('provider');
    await patchCompany({ transcriptionProvider: provider });
    setCompanySaving('');
  }

  async function handleSaveKey(field, value, resetFn, hideFn) {
    if (!value.trim()) return;
    setCompanySaving(field);
    await patchCompany({ [field]: value.trim() });
    setCompanySaving('');
    resetFn('');
    hideFn(false);
  }

  async function handleClearKey(field) {
    setCompanySaving(field);
    await patchCompany({ [field]: null });
    setCompanySaving('');
  }

  async function fetchCredits() {
    setCreditsLoading(true);
    setCreditsError('');
    setCredits(null);
    const res = await apiFetch('/settings/openai-credits', { token });
    if (!res) return;
    const data = await res.json();
    if (!res.ok) {
      setCreditsError(data.error || 'Erro desconhecido.');
    } else {
      setCredits(data);
    }
    setCreditsLoading(false);
  }

  if (!settings) return <div style={styles.empty}>Carregando...</div>;

  return (
    <div style={styles.page}>
      <div style={styles.section}>
        <h2 style={styles.heading}>Configurações</h2>

        <div style={styles.block}>
          <div style={styles.blockHeader}>
            <span style={styles.blockTitle}>Provedor de transcrição</span>
            {saving && <span style={styles.hint}>Salvando...</span>}
            {saved && <span style={{ ...styles.hint, color: '#22c55e' }}>✓ Salvo</span>}
          </div>
          <div style={styles.providerGrid}>
            {(!settings.allowedProviders || settings.allowedProviders.includes('groq')) && (
              <ProviderCard
                id="groq"
                label="Groq — Whisper large-v3"
                description="Gratuito para uso pessoal. Mais rápido e preciso que o whisper-1. Recomendado."
                active={settings.provider === 'groq'}
                keySet={settings.groqKeySet}
                onSelect={handleSelectProvider}
              />
            )}
            {(!settings.allowedProviders || settings.allowedProviders.includes('openai')) && (
              <ProviderCard
                id="openai"
                label="OpenAI — Whisper-1"
                description="Pago por minuto de áudio (~$0.006/min). Requer créditos na conta OpenAI."
                active={settings.provider === 'openai'}
                keySet={settings.openaiKeySet}
                onSelect={handleSelectProvider}
              />
            )}
          </div>
        </div>

        {user?.role === 'ADMIN' && settings?.companyMode !== undefined && (
          <div style={styles.block}>
            <div style={styles.blockHeader}>
              <span style={styles.blockTitle}>Provedor da empresa</span>
              {companySaved && <span style={{ ...styles.hint, color: '#22c55e' }}>✓ {companySaved}</span>}
            </div>
            <p style={styles.hint}>
              Escolha se esta empresa usa o provedor da plataforma ou um provedor próprio com suas chaves de API.
            </p>
            <div style={styles.modeRow}>
              {[['platform', 'Plataforma'], ['own', 'Provedor próprio']].map(([val, label]) => (
                <button
                  key={val}
                  style={{ ...styles.modeBtn, ...(settings.companyMode === val ? styles.modeBtnActive : {}) }}
                  onClick={() => handleCompanyMode(val)}
                  disabled={companySaving === 'mode' || settings.companyMode === val}
                >
                  {label}
                </button>
              ))}
            </div>

            {settings.companyMode === 'own' && (
              <div style={styles.ownConfig}>
                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-h)' }}>Provedor</span>
                <div style={styles.modeRow}>
                  {[['groq', 'Groq — Whisper large-v3'], ['openai', 'OpenAI — Whisper-1']].map(([val, label]) => (
                    <button
                      key={val}
                      style={{ ...styles.modeBtn, ...(settings.companyProvider === val ? styles.modeBtnActive : {}) }}
                      onClick={() => handleCompanyProvider(val)}
                      disabled={companySaving === 'provider' || settings.companyProvider === val}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-h)', marginTop: 4 }}>Chaves de API</span>
                <div style={styles.keyList}>
                  <div style={styles.keyRow}>
                    <code style={styles.code}>GROQ_API_KEY</code>
                    <span style={{ color: settings.companyGroqKeySet ? '#22c55e' : '#f59e0b', fontSize: 13 }}>
                      {settings.companyGroqKeySet ? '✓ Configurada' : '⚠ Não configurada'}
                    </span>
                    {!showGroqInput ? (
                      <div style={styles.keyActionGroup}>
                        <button style={styles.setKeyBtn} onClick={() => setShowGroqInput(true)}>
                          {settings.companyGroqKeySet ? 'Alterar' : 'Definir'}
                        </button>
                        {settings.companyGroqKeySet && (
                          <button style={styles.clearKeyBtn} onClick={() => handleClearKey('groqKey')} disabled={!!companySaving}>
                            Remover
                          </button>
                        )}
                      </div>
                    ) : (
                      <div style={styles.keyInputGroup}>
                        <input
                          style={styles.keyInput}
                          type="password"
                          value={groqInput}
                          onChange={(e) => setGroqInput(e.target.value)}
                          placeholder="gsk_..."
                          autoFocus
                        />
                        <button style={styles.saveKeyBtn} onClick={() => handleSaveKey('groqKey', groqInput, setGroqInput, setShowGroqInput)} disabled={!!companySaving}>
                          Salvar
                        </button>
                        <button style={styles.cancelKeyBtn} onClick={() => { setShowGroqInput(false); setGroqInput(''); }}>
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>

                  <div style={styles.keyRow}>
                    <code style={styles.code}>OPENAI_API_KEY</code>
                    <span style={{ color: settings.companyOpenaiKeySet ? '#22c55e' : '#f59e0b', fontSize: 13 }}>
                      {settings.companyOpenaiKeySet ? '✓ Configurada' : '⚠ Não configurada'}
                    </span>
                    {!showOpenaiInput ? (
                      <div style={styles.keyActionGroup}>
                        <button style={styles.setKeyBtn} onClick={() => setShowOpenaiInput(true)}>
                          {settings.companyOpenaiKeySet ? 'Alterar' : 'Definir'}
                        </button>
                        {settings.companyOpenaiKeySet && (
                          <button style={styles.clearKeyBtn} onClick={() => handleClearKey('openaiKey')} disabled={!!companySaving}>
                            Remover
                          </button>
                        )}
                      </div>
                    ) : (
                      <div style={styles.keyInputGroup}>
                        <input
                          style={styles.keyInput}
                          type="password"
                          value={openaiInput}
                          onChange={(e) => setOpenaiInput(e.target.value)}
                          placeholder="sk-..."
                          autoFocus
                        />
                        <button style={styles.saveKeyBtn} onClick={() => handleSaveKey('openaiKey', openaiInput, setOpenaiInput, setShowOpenaiInput)} disabled={!!companySaving}>
                          Salvar
                        </button>
                        <button style={styles.cancelKeyBtn} onClick={() => { setShowOpenaiInput(false); setOpenaiInput(''); }}>
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <div style={styles.block}>
          <div style={styles.blockHeader}>
            <span style={styles.blockTitle}>Créditos OpenAI</span>
            <button style={styles.checkBtn} onClick={fetchCredits} disabled={creditsLoading}>
              {creditsLoading ? 'Verificando...' : 'Verificar saldo'}
            </button>
          </div>

          {creditsError && (
            <div style={styles.errorBox}>
              <strong>Não foi possível obter o saldo:</strong> {creditsError}
              <p style={styles.errorHint}>
                Consulte diretamente em{' '}
                <a href="https://platform.openai.com/settings/organization/billing/overview" target="_blank" rel="noreferrer" style={styles.link}>
                  platform.openai.com/billing
                </a>
              </p>
            </div>
          )}

          {credits && (
            <div style={styles.creditsBox}>
              <CreditRow label="Total concedido" value={credits.total_granted} />
              <CreditRow label="Total usado" value={credits.total_used} color="#f59e0b" />
              <div style={styles.divider} />
              <CreditRow label="Disponível" value={credits.total_available} color="#22c55e" />
            </div>
          )}

          {!credits && !creditsError && (
            <p style={styles.hint}>
              Clique em "Verificar saldo" para consultar os créditos da sua conta OpenAI.
            </p>
          )}
        </div>

        <KeywordSetsSection token={token} isAdmin={user?.role === 'ADMIN'} />

        <div style={styles.block}>
          <span style={styles.blockTitle}>Chaves de API</span>
          <p style={styles.hint}>
            As chaves são configuradas no arquivo <code style={styles.code}>/api/.env</code>. Reinicie a API após alterar.
          </p>
          <div style={styles.keyList}>
            <KeyRow name="OPENAI_API_KEY" set={settings.openaiKeySet} />
            <KeyRow name="GROQ_API_KEY" set={settings.groqKeySet} />
          </div>
        </div>
      </div>
    </div>
  );
}

function KeyRow({ name, set }) {
  return (
    <div style={styles.keyRow}>
      <code style={styles.code}>{name}</code>
      <span style={{ color: set ? '#22c55e' : '#f59e0b', fontSize: 13 }}>
        {set ? '✓ Configurada' : '⚠ Não configurada'}
      </span>
    </div>
  );
}

const styles = {
  page: {
    padding: '32px',
    textAlign: 'left',
    maxWidth: 720,
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 32,
  },
  heading: {
    margin: 0,
    fontSize: 28,
    fontWeight: 600,
    color: 'var(--text-h)',
  },
  block: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12,
  },
  blockHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  blockTitle: {
    fontWeight: 600,
    fontSize: 15,
    color: 'var(--text-h)',
  },
  providerGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12,
  },
  providerCard: {
    textAlign: 'left',
    padding: '16px 18px',
    borderRadius: 12,
    border: '2px solid var(--border)',
    background: 'var(--bg)',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    transition: 'border-color 0.15s',
  },
  providerCardActive: {
    borderColor: 'var(--accent)',
    backgroundColor: 'var(--accent-bg)',
  },
  providerTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  providerLabel: {
    fontWeight: 600,
    fontSize: 14,
    color: 'var(--text-h)',
  },
  activeBadge: {
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 20,
    border: '1px solid var(--border)',
    color: 'var(--text)',
  },
  activeBadgeOn: {
    border: '1px solid var(--accent)',
    color: 'var(--accent)',
  },
  providerDesc: {
    margin: 0,
    fontSize: 13,
    color: 'var(--text)',
    lineHeight: '150%',
  },
  keyStatus: {
    fontSize: 12,
    fontWeight: 500,
  },
  checkBtn: {
    background: 'none',
    border: '1px solid var(--border)',
    borderRadius: 8,
    padding: '5px 14px',
    cursor: 'pointer',
    color: 'var(--text)',
    fontSize: 13,
  },
  creditsBox: {
    border: '1px solid var(--border)',
    borderRadius: 12,
    padding: '16px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  creditRow: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  creditLabel: {
    fontSize: 14,
    color: 'var(--text)',
  },
  creditValue: {
    fontSize: 15,
    fontWeight: 600,
    color: 'var(--text-h)',
  },
  divider: {
    height: 1,
    background: 'var(--border)',
  },
  errorBox: {
    backgroundColor: 'rgba(239,68,68,0.08)',
    border: '1px solid rgba(239,68,68,0.3)',
    borderRadius: 10,
    padding: '12px 16px',
    fontSize: 13,
    color: '#ef4444',
  },
  errorHint: {
    margin: '6px 0 0',
    color: 'var(--text)',
  },
  link: {
    color: 'var(--accent)',
  },
  keyList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  keyRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    padding: '10px 14px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    flexWrap: 'wrap',
  },
  hint: {
    margin: 0,
    fontSize: 13,
    color: 'var(--text)',
  },
  setsList: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  setCard: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '12px 14px',
    borderRadius: 10,
    border: '1px solid var(--border)',
    gap: 12,
  },
  setInfo: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
  },
  setName: {
    fontWeight: 600,
    fontSize: 14,
    color: 'var(--text-h)',
  },
  kwList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 4,
  },
  webhookBadge: {
    fontSize: 10,
    fontWeight: 600,
    padding: '2px 7px',
    borderRadius: 20,
    background: 'rgba(34,197,94,0.1)',
    color: '#22c55e',
    border: '1px solid rgba(34,197,94,0.3)',
  },
  kwBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    fontSize: 11,
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: 20,
    background: 'var(--accent-bg)',
    color: 'var(--accent)',
    fontFamily: 'var(--mono)',
  },
  kwType: {
    fontSize: 10,
    fontWeight: 400,
    opacity: 0.7,
  },
  createForm: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    padding: '14px 16px',
    border: '1px dashed var(--border)',
    borderRadius: 10,
  },
  input: {
    padding: '8px 12px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    fontSize: 13,
    background: 'var(--bg)',
    color: 'var(--text-h)',
  },
  createBtn: {
    padding: '8px 16px',
    borderRadius: 8,
    border: 'none',
    background: 'var(--accent)',
    color: '#fff',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    alignSelf: 'flex-start',
  },
  editSmallBtn: {
    padding: '4px 10px',
    borderRadius: 6,
    border: '1px solid var(--border)',
    background: 'none',
    color: 'var(--text)',
    fontSize: 12,
    cursor: 'pointer',
  },
  saveSmallBtn: {
    padding: '4px 10px',
    borderRadius: 6,
    border: 'none',
    background: 'var(--accent)',
    color: '#fff',
    fontSize: 12,
    cursor: 'pointer',
  },
  cancelSmallBtn: {
    padding: '4px 10px',
    borderRadius: 6,
    border: '1px solid var(--border)',
    background: 'none',
    color: 'var(--text)',
    fontSize: 12,
    cursor: 'pointer',
  },
  deleteSmallBtn: {
    padding: '4px 8px',
    borderRadius: 6,
    border: '1px solid rgba(239,68,68,0.3)',
    background: 'none',
    color: '#ef4444',
    fontSize: 12,
    cursor: 'pointer',
  },
  code: {
    fontFamily: 'var(--mono)',
    fontSize: 13,
    padding: '2px 6px',
    borderRadius: 4,
    background: 'var(--code-bg)',
    color: 'var(--text-h)',
  },
  empty: {
    padding: 64,
    color: 'var(--text)',
    fontSize: 15,
  },
  modeRow: {
    display: 'flex',
    gap: 8,
    flexWrap: 'wrap',
  },
  modeBtn: {
    padding: '7px 18px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    background: 'none',
    color: 'var(--text)',
    fontSize: 13,
    cursor: 'pointer',
  },
  modeBtnActive: {
    background: 'var(--accent)',
    color: '#fff',
    border: 'none',
    fontWeight: 600,
  },
  ownConfig: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    padding: '14px 16px',
    borderRadius: 10,
    border: '1px solid var(--border)',
    background: 'var(--code-bg)',
  },
  keyActionGroup: {
    display: 'flex',
    gap: 6,
    marginLeft: 'auto',
  },
  keyInputGroup: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  keyInput: {
    flex: 1,
    padding: '5px 10px',
    borderRadius: 6,
    border: '1px solid var(--border)',
    background: 'var(--bg)',
    color: 'var(--text-h)',
    fontSize: 13,
    fontFamily: 'var(--mono)',
  },
  setKeyBtn: {
    padding: '4px 12px',
    borderRadius: 6,
    border: '1px solid var(--border)',
    background: 'none',
    color: 'var(--text)',
    fontSize: 12,
    cursor: 'pointer',
  },
  clearKeyBtn: {
    padding: '4px 12px',
    borderRadius: 6,
    border: '1px solid rgba(239,68,68,0.3)',
    background: 'none',
    color: '#ef4444',
    fontSize: 12,
    cursor: 'pointer',
  },
  saveKeyBtn: {
    padding: '4px 12px',
    borderRadius: 6,
    border: 'none',
    background: 'var(--accent)',
    color: '#fff',
    fontSize: 12,
    cursor: 'pointer',
    fontWeight: 600,
  },
  cancelKeyBtn: {
    padding: '4px 12px',
    borderRadius: 6,
    border: '1px solid var(--border)',
    background: 'none',
    color: 'var(--text)',
    fontSize: 12,
    cursor: 'pointer',
  },
};
