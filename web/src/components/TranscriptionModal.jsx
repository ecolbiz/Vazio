import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

function fmtHHMM(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function computeElapsed(startHHMM, endHHMM) {
  if (!startHHMM || !endHHMM) return '';
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return '';
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60;
  if (diff < 1) diff = 1;
  const h = Math.floor(diff / 60);
  const m = diff % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function stripJsonComments(str) {
  // Remove # and // line comments, then trailing commas before } or ]
  return str
    .replace(/\/\/[^\n]*/g, '')
    .replace(/#[^\n]*/g, '')
    .replace(/,(\s*[}\]])/g, '$1');
}

function interpolate(value, ctx) {
  if (typeof value === 'string') return value.replace(/\{\{([^}]+)\}\}/g, (_, k) => ctx[k.trim()] ?? '');
  if (Array.isArray(value)) return value.map((v) => interpolate(v, ctx));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, interpolate(v, ctx)]));
  return value;
}

function buildCurl(webhook, fields, audio, transcription) {
  const ctx = {
    ...fields,
    __audioId__: audio.id,
    __recordedAt__: audio.createdAt || '',
    __recordedBy__: audio.user?.name || '',
    __auditedAt__: transcription?.auditedAt || '',
    __auditedBy__: transcription?.auditedBy?.name || '',
  };

  let body;
  let bodyError = null;
  const raw = webhook.bodyTemplate || '{}';
  // Interpolate as raw string first, then parse — allows unquoted {{TOKEN}} to produce numbers
  const interpolatedStr = stripJsonComments(raw).replace(/\{\{([^}]+)\}\}/g, (match, k) => {
    const val = ctx[k.trim()];
    return val !== undefined && val !== '' ? String(val) : match;
  });
  try {
    body = JSON.parse(interpolatedStr);
  } catch (e) {
    bodyError = e.message;
    body = interpolatedStr;
  }

  let extra = {};
  try { extra = JSON.parse(stripJsonComments(webhook.extraHeaders || '{}')); } catch {}

  const headers = { 'Content-Type': 'application/json', ...extra };
  if (webhook.authType === 'bearer') headers['Authorization'] = `Bearer ${webhook.authToken}`;
  if (webhook.authType === 'basic') headers['Authorization'] = `Basic ${btoa(`${webhook.authUser}:${webhook.authPass}`)}`;
  if (webhook.authType === 'apikey') headers[webhook.authHeader || 'X-API-Key'] = webhook.authKey;

  const headerFlags = Object.entries(headers)
    .map(([k, v]) => `  -H '${k}: ${v}'`)
    .join(' \\\n');

  const bodyStr = typeof body === 'string' ? body : JSON.stringify(body, null, 2);
  const curlStr = `curl -X ${webhook.method || 'POST'} '${webhook.url}' \\\n${headerFlags} \\\n  -d '${bodyStr}'`;

  return { curl: curlStr, bodyError };
}

function DispatchResultModal({ result, onClose }) {
  const isOk = result.ok;
  let bodyDisplay = result.body || '(sem resposta)';
  try { bodyDisplay = JSON.stringify(JSON.parse(result.body), null, 2); } catch {}
  return (
    <div style={curlStyles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={curlStyles.box}>
        <div style={curlStyles.header}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={curlStyles.title}>Retorno do envio</span>
            <span style={{ fontSize: 12, fontWeight: 700, padding: '2px 10px', borderRadius: 20, background: isOk ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', color: isOk ? '#22c55e' : '#ef4444', border: `1px solid ${isOk ? '#22c55e' : '#ef4444'}` }}>
              HTTP {result.status}
            </span>
          </div>
          <button style={curlStyles.closeBtn} onClick={onClose}>✕</button>
        </div>
        {!isOk && (
          <div style={curlStyles.errorBanner}>
            <strong>Envio falhou</strong> — a API retornou um status de erro.
          </div>
        )}
        <pre style={curlStyles.pre}>{bodyDisplay}</pre>
      </div>
    </div>
  );
}

function CurlModal({ curl, bodyError, onClose }) {
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard.writeText(curl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <div style={curlStyles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={curlStyles.box}>
        <div style={curlStyles.header}>
          <span style={curlStyles.title}>cURL equivalente</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button style={curlStyles.copyBtn} onClick={copy}>{copied ? '✓ Copiado' : 'Copiar'}</button>
            <button style={curlStyles.closeBtn} onClick={onClose}>✕</button>
          </div>
        </div>
        {bodyError && (
          <div style={curlStyles.errorBanner}>
            <strong>Body template com JSON inválido</strong> — remova os comentários (<code>#</code> ou <code>//</code>) e verifique vírgulas. Erro: {bodyError}
          </div>
        )}
        <pre style={curlStyles.pre}>{curl}</pre>
      </div>
    </div>
  );
}

const curlStyles = {
  overlay: { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 200, padding: 16 },
  box: { background: 'var(--bg)', borderRadius: 14, width: '100%', maxWidth: 700, maxHeight: '80vh', display: 'flex', flexDirection: 'column', boxShadow: 'var(--shadow)' },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid var(--border)' },
  title: { fontWeight: 600, fontSize: 15, color: 'var(--text-h)' },
  copyBtn: { padding: '6px 14px', borderRadius: 7, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' },
  closeBtn: { background: 'none', border: 'none', fontSize: 16, cursor: 'pointer', color: 'var(--text)', padding: '2px 6px' },
  errorBanner: { padding: '10px 20px', background: 'rgba(239,68,68,0.08)', borderBottom: '1px solid rgba(239,68,68,0.25)', fontSize: 12, color: '#ef4444', lineHeight: '160%' },
  pre: { flex: 1, overflowY: 'auto', margin: 0, padding: '16px 20px', fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--text-h)', background: 'var(--code-bg)', borderRadius: '0 0 14px 14px', whiteSpace: 'pre-wrap', wordBreak: 'break-all' },
};

export default function TranscriptionModal({ audio, token, user, onClose }) {
  const [transcription, setTranscription] = useState(null);
  const [keywordSets, setKeywordSets] = useState([]);
  const [selectedSetId, setSelectedSetId] = useState('');
  const [fields, setFields] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [applying, setApplying] = useState(false);
  const [normalizing, setNormalizing] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState(null);
  const [showCurl, setShowCurl] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch(`/audios/${audio.id}/transcription`, { token }).then((r) => r?.json()),
      apiFetch('/keyword-sets', { token }).then((r) => r?.json()),
    ]).then(([t, ks]) => {
      const loadedSets = Array.isArray(ks) ? ks : [];
      if (t && !t.error) {
        setTranscription(t);
        const setId = t.keywordSetId || '';
        setSelectedSetId(setId);
        const loadedFields = { ...(t.fields || {}) };

        // Pre-fill StartTime/EndTime/ElapsedTime from session if fields are empty
        const activeSet = loadedSets.find((s) => s.id === setId);
        const kws = activeSet?.keywords || [];
        for (const kw of kws) {
          if (kw.type === 'StartTime' && !loadedFields[kw.name] && t.sessionStartedAt)
            loadedFields[kw.name] = fmtHHMM(t.sessionStartedAt);
          if (kw.type === 'EndTime' && !loadedFields[kw.name] && t.sessionEndedAt)
            loadedFields[kw.name] = fmtHHMM(t.sessionEndedAt);
        }
        const stKw = kws.find((kw) => kw.type === 'StartTime');
        const etKw = kws.find((kw) => kw.type === 'EndTime');
        if (stKw && etKw) {
          const elapsed = computeElapsed(loadedFields[stKw.name], loadedFields[etKw.name]);
          if (elapsed) {
            for (const kw of kws) {
              if (kw.type === 'ElapsedTime' && !loadedFields[kw.name]) loadedFields[kw.name] = elapsed;
            }
          }
        }
        setFields(loadedFields);
      }
      setKeywordSets(loadedSets);
      setLoading(false);
    });
  }, [audio.id, token]);

  async function handleApply(setId) {
    setApplying(true);
    setSelectedSetId(setId);
    const res = await apiFetch(`/audios/${audio.id}/transcription/apply`, {
      token,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keywordSetId: setId || null }),
    });
    if (res) {
      const t = await res.json();
      setTranscription(t);
      setFields(t.fields || {});
    }
    setApplying(false);
  }

  async function handleNormalize() {
    setNormalizing(true);
    const res = await apiFetch(`/audios/${audio.id}/transcription/normalize`, {
      token,
      method: 'POST',
    });
    if (res && res.ok) {
      const t = await res.json();
      setTranscription(t);
      setFields(t.fields || {});
    }
    setNormalizing(false);
  }

  async function handleAudit() {
    setAuditing(true);
    const isAudited = !!transcription?.auditedAt;
    const res = await apiFetch(`/audios/${audio.id}/transcription/audit`, {
      token,
      method: isAudited ? 'DELETE' : 'POST',
    });
    if (res && res.ok) {
      const t = await res.json();
      setTranscription(t);
      setFields(t.fields || {});
    }
    setAuditing(false);
  }

  async function handleDispatch() {
    setDispatching(true);
    setDispatchResult(null);
    const res = await apiFetch(`/audios/${audio.id}/transcription/dispatch`, {
      token,
      method: 'POST',
    });
    if (res) {
      const data = await res.json();
      if (res.ok) {
        setDispatchResult({ ok: data.ok, status: data.status, body: data.body });
      } else {
        setDispatchResult({ ok: false, status: data.status || res.status, body: data.error || '' });
      }
    }
    setDispatching(false);
  }

  async function handleSave() {
    setSaving(true);
    setSaveError('');
    const res = await apiFetch(`/audios/${audio.id}/transcription`, {
      token,
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields, keywordSetId: selectedSetId || null }),
    });
    if (res) {
      const data = await res.json();
      if (res.ok) {
        setTranscription(data);
        setFields(data.fields || {});
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
      } else {
        setSaveError(data.error || 'Erro ao salvar.');
      }
    }
    setSaving(false);
  }

  const activeSet = keywordSets.find((s) => s.id === selectedSetId);
  const keywords = activeSet?.keywords || Object.keys(fields).map((k) => ({ name: k, type: 'String' }));
  const startTimeKw = keywords.find((kw) => typeof kw !== 'string' && kw.type === 'StartTime');
  const endTimeKw = keywords.find((kw) => typeof kw !== 'string' && kw.type === 'EndTime');

  return (
    <div style={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div style={styles.modal}>
        <div style={styles.header}>
          <h2 style={styles.title}>Transcrição</h2>
          <button style={styles.closeBtn} onClick={onClose}>✕</button>
        </div>

        {loading ? (
          <div style={styles.empty}>Carregando...</div>
        ) : (
          <div style={styles.body}>
            <section style={styles.section}>
              <label style={styles.label}>Conjunto de palavras-chave</label>
              <select
                style={{ ...styles.select, ...(transcription?.auditedAt ? styles.fieldInputLocked : {}) }}
                value={selectedSetId}
                onChange={(e) => handleApply(e.target.value)}
                disabled={applying || !!transcription?.auditedAt}
              >
                <option value="">— Sem conjunto —</option>
                {keywordSets.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              {applying && <span style={styles.hint}>Aplicando...</span>}
            </section>

            {keywords.length > 0 && (
              <section style={styles.section}>
                <label style={styles.label}>Campos extraídos</label>
                <div style={styles.fieldsGrid}>
                  {keywords.map((kw) => {
                    const name = typeof kw === 'string' ? kw : kw.name;
                    const type = typeof kw === 'string' ? 'String' : kw.type;
                    const defaultPlaceholder = { Date: 'DD/MM/AAAA', Time: 'HH:MM', Datetime: 'DD/MM/AAAA HH:MM', Integer: '0', Decimal: `0.${'0'.repeat(kw.decimals ?? 2)}` }[type] || '';
                    const placeholder = kw.mask || defaultPlaceholder;
                    const isDropdown = type === 'Dropdown';
                    const isStartTime = type === 'StartTime';
                    const isEndTime = type === 'EndTime';
                    const isElapsedTime = type === 'ElapsedTime';
                    const dropdownOptions = isDropdown
                      ? (kw.options || []).map((o) =>
                          typeof o === 'string' ? { id: o, label: o } : { id: o.id ?? o.label, label: o.label }
                        )
                      : [];

                    const liveElapsed = (isElapsedTime && startTimeKw && endTimeKw)
                      ? computeElapsed(fields[startTimeKw.name] || '', fields[endTimeKw.name] || '')
                      : null;

                    return (
                      <div key={name} style={styles.fieldRow}>
                        <div style={styles.fieldKeyWrap}>
                          <span style={styles.fieldKey}>{name}</span>
                          <span style={styles.fieldType}>{type}</span>
                        </div>
                        {(isStartTime || isEndTime) ? (
                          <input
                            type="time"
                            style={{ ...styles.fieldInput, ...(transcription?.auditedAt ? styles.fieldInputLocked : {}) }}
                            value={fields[name] || ''}
                            readOnly={!!transcription?.auditedAt}
                            onChange={(e) => {
                              if (transcription?.auditedAt) return;
                              const val = e.target.value;
                              setFields((f) => {
                                const updated = { ...f, [name]: val };
                                const sv = isStartTime ? val : (f[startTimeKw?.name] || '');
                                const ev = isEndTime ? val : (f[endTimeKw?.name] || '');
                                const elapsed = computeElapsed(sv, ev);
                                if (elapsed) {
                                  for (const ekw of keywords) {
                                    if (typeof ekw !== 'string' && ekw.type === 'ElapsedTime') updated[ekw.name] = elapsed;
                                  }
                                }
                                return updated;
                              });
                            }}
                          />
                        ) : isElapsedTime ? (
                          <div style={styles.sessionTimeBadge}>
                            {(liveElapsed || fields[name])
                              ? <><span style={styles.sessionTimeIcon}>⏱</span><span style={styles.sessionTimeValue}>{liveElapsed || fields[name]}</span></>
                              : <span style={styles.sessionTimeEmpty}>calculado ao normalizar</span>
                            }
                          </div>
                        ) : isDropdown ? (
                          <select
                            style={{ ...styles.fieldInput, ...(transcription?.auditedAt ? styles.fieldInputLocked : {}), cursor: transcription?.auditedAt ? 'not-allowed' : 'pointer' }}
                            value={fields[name] || ''}
                            disabled={!!transcription?.auditedAt}
                            onChange={(e) => setFields((f) => ({ ...f, [name]: e.target.value }))}
                          >
                            <option value="">— selecionar —</option>
                            {dropdownOptions.map((o) => (
                              <option key={o.id} value={o.id}>{o.label}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            style={{ ...styles.fieldInput, ...(transcription?.auditedAt ? styles.fieldInputLocked : {}) }}
                            value={fields[name] || ''}
                            placeholder={placeholder}
                            readOnly={!!transcription?.auditedAt}
                            onChange={(e) => setFields((f) => ({ ...f, [name]: e.target.value }))}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section style={styles.section}>
              <label style={styles.label}>Transcrição completa</label>
              <div style={styles.fullText}>
                {transcription?.fullText || audio.transcriptRaw || '(sem texto)'}
              </div>
            </section>
          </div>
        )}

        <div style={styles.footer}>
          <div style={styles.footerLeft}>
            {transcription?.auditedAt ? (
              <span style={styles.auditedLabel}>
                ✓ Auditado em {new Date(transcription.auditedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
                {transcription.auditedBy?.name ? ` · ${transcription.auditedBy.name}` : ''}
              </span>
            ) : selectedSetId ? (
              <button
                style={{ ...styles.normalizeBtn, ...(normalizing ? styles.saveBtnDisabled : {}) }}
                onClick={handleNormalize}
                disabled={normalizing || loading}
              >
                {normalizing ? 'Normalizando...' : 'Normalizar campos'}
              </button>
            ) : null}
          </div>
          <div style={styles.footerRight}>
            {activeSet?.webhook?.url && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {user?.role === 'ADMIN' && (
                  <button style={styles.curlBtn} onClick={() => setShowCurl(true)} disabled={loading}>
                    Ver cURL
                  </button>
                )}
                <button
                  style={{ ...styles.dispatchBtn, ...(dispatching ? styles.saveBtnDisabled : {}) }}
                  onClick={handleDispatch}
                  disabled={dispatching || loading}
                  title={`Enviar para ${activeSet.webhook.url}`}
                >
                  {dispatching ? 'Enviando...' : '⇒ Enviar'}
                </button>
              </div>
            )}
            {saveError && <span style={styles.saveError}>{saveError}</span>}
            <button style={styles.cancelBtn} onClick={onClose}>Fechar</button>
            <button
              style={{
                ...styles.auditBtn,
                ...(transcription?.auditedAt ? styles.auditBtnActive : {}),
                ...(auditing ? styles.saveBtnDisabled : {}),
              }}
              onClick={handleAudit}
              disabled={auditing || loading}
            >
              {auditing ? '...' : transcription?.auditedAt ? 'Remover Audit' : 'Audit Feito'}
            </button>
            <button
              style={{ ...styles.saveBtn, ...(saving ? styles.saveBtnDisabled : {}) }}
              onClick={handleSave}
              disabled={saving || loading || !!transcription?.auditedAt}
            >
              {saving ? 'Salvando...' : saved ? '✓ Salvo' : 'Salvar'}
            </button>
          </div>
        </div>
      </div>
      {showCurl && activeSet?.webhook && (() => {
        const { curl, bodyError } = buildCurl(activeSet.webhook, fields, audio, transcription);
        return <CurlModal curl={curl} bodyError={bodyError} onClose={() => setShowCurl(false)} />;
      })()}
      {dispatchResult && (
        <DispatchResultModal result={dispatchResult} onClose={() => setDispatchResult(null)} />
      )}
    </div>
  );
}

const styles = {
  overlay: {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    padding: 16,
  },
  modal: {
    background: 'var(--bg)',
    borderRadius: 16,
    width: '100%',
    maxWidth: 640,
    maxHeight: '90vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: 'var(--shadow)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '20px 24px 16px',
    borderBottom: '1px solid var(--border)',
  },
  title: {
    margin: 0,
    fontSize: 20,
    fontWeight: 600,
    color: 'var(--text-h)',
  },
  closeBtn: {
    background: 'none',
    border: 'none',
    fontSize: 18,
    cursor: 'pointer',
    color: 'var(--text)',
    padding: 4,
  },
  body: {
    flex: 1,
    overflowY: 'auto',
    padding: '20px 24px',
    display: 'flex',
    flexDirection: 'column',
    gap: 24,
  },
  section: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: 600,
    color: 'var(--text)',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
  },
  select: {
    padding: '10px 12px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    background: 'var(--bg)',
    color: 'var(--text-h)',
    fontSize: 14,
    cursor: 'pointer',
  },
  hint: {
    fontSize: 12,
    color: 'var(--text)',
  },
  fieldsGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  },
  fieldRow: {
    display: 'grid',
    gridTemplateColumns: '120px 1fr',
    alignItems: 'center',
    gap: 12,
  },
  fieldKeyWrap: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: 1,
  },
  fieldKey: {
    fontSize: 13,
    fontWeight: 600,
    color: 'var(--accent)',
    fontFamily: 'var(--mono)',
  },
  fieldType: {
    fontSize: 10,
    color: 'var(--text)',
  },
  fieldInput: {
    padding: '8px 12px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    background: 'var(--bg)',
    color: 'var(--text-h)',
    fontSize: 14,
    width: '100%',
    boxSizing: 'border-box',
  },
  fieldInputLocked: {
    opacity: 0.6,
    cursor: 'not-allowed',
    background: 'var(--code-bg)',
  },
  sessionTimeBadge: {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '7px 12px',
    borderRadius: 8,
    background: 'rgba(245,158,11,0.08)',
    border: '1px solid rgba(245,158,11,0.3)',
  },
  sessionTimeIcon: { fontSize: 13 },
  sessionTimeValue: { fontSize: 14, fontWeight: 600, color: '#d97706', fontFamily: 'var(--mono)' },
  sessionTimeEmpty: { fontSize: 13, color: 'var(--text)', fontStyle: 'italic' },
  fullText: {
    padding: '14px 16px',
    background: 'var(--code-bg)',
    borderRadius: 10,
    fontSize: 14,
    lineHeight: '160%',
    color: 'var(--text-h)',
    whiteSpace: 'pre-wrap',
    fontFamily: 'var(--mono)',
    maxHeight: 200,
    overflowY: 'auto',
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: '16px 24px',
    borderTop: '1px solid var(--border)',
  },
  footerLeft: {
    display: 'flex',
    alignItems: 'center',
  },
  footerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
  },
  auditedLabel: {
    fontSize: 12,
    color: '#8b5cf6',
    fontWeight: 600,
  },
  normalizeBtn: {
    padding: '10px 20px',
    borderRadius: 8,
    border: '1px solid var(--accent)',
    background: 'none',
    color: 'var(--accent)',
    fontSize: 14,
    cursor: 'pointer',
  },
  curlBtn: {
    padding: '10px 16px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    background: 'none',
    color: 'var(--text)',
    fontSize: 13,
    cursor: 'pointer',
    fontFamily: 'var(--mono)',
  },
  dispatchBtn: {
    padding: '10px 18px',
    borderRadius: 8,
    border: '1px solid #22c55e',
    background: 'none',
    color: '#22c55e',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  auditBtn: {
    padding: '10px 20px',
    borderRadius: 8,
    border: '1px solid #8b5cf6',
    background: 'none',
    color: '#8b5cf6',
    fontSize: 14,
    cursor: 'pointer',
  },
  auditBtnActive: {
    background: '#8b5cf6',
    color: '#fff',
  },
  cancelBtn: {
    padding: '10px 20px',
    borderRadius: 8,
    border: '1px solid var(--border)',
    background: 'none',
    color: 'var(--text)',
    fontSize: 14,
    cursor: 'pointer',
  },
  saveBtn: {
    padding: '10px 24px',
    borderRadius: 8,
    border: 'none',
    background: 'var(--accent)',
    color: '#fff',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
  },
  saveBtnDisabled: {
    opacity: 0.6,
    cursor: 'not-allowed',
  },
  saveError: {
    fontSize: 12,
    color: '#ef4444',
    fontWeight: 600,
  },
  empty: {
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 48,
    color: 'var(--text)',
    fontSize: 14,
  },
};
