import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

const MONTHS = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];

function fmtBRL(v) {
  return Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function fmtDuration(s) {
  if (!s) return '—';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  if (h > 0) return `${h}h ${String(m).padStart(2,'0')}m ${String(sec).padStart(2,'0')}s`;
  if (m > 0) return `${m}m ${String(sec).padStart(2,'0')}s`;
  return `${sec}s`;
}

export default function Billing({ token }) {
  const now = new Date();
  const [tab, setTab] = useState('periods');
  const [year, setYear]   = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [periods, setPeriods]     = useState([]);
  const [plans, setPlans]         = useState([]);
  const [providers, setProviders] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [usage, setUsage]         = useState([]);
  const [loading, setLoading]     = useState(false);
  const [generating, setGenerating] = useState(null);
  const [planForm, setPlanForm]   = useState(null);
  const [planSaving, setPlanSaving] = useState(false);
  const [provSaving, setProvSaving] = useState(null);

  useEffect(() => {
    Promise.all([
      apiFetch('/super-admin/billing/plans', { token }).then((r) => r?.json()),
      apiFetch('/super-admin/providers', { token }).then((r) => r?.json()),
      apiFetch('/super-admin/companies', { token }).then((r) => r?.json()),
    ]).then(([p, pr, c]) => {
      if (Array.isArray(p))  setPlans(p);
      if (Array.isArray(pr)) setProviders(pr);
      if (Array.isArray(c))  setCompanies(c);
    });
  }, []);

  useEffect(() => {
    if (tab === 'periods') loadPeriods();
    if (tab === 'usage')   loadUsage();
  }, [tab, year, month]);

  async function loadPeriods() {
    setLoading(true);
    const res = await apiFetch(`/super-admin/billing/periods?year=${year}&month=${month}`, { token });
    if (res?.ok) setPeriods(await res.json());
    setLoading(false);
  }

  async function loadUsage() {
    setLoading(true);
    const res = await apiFetch(`/super-admin/billing/usage?year=${year}&month=${month}`, { token });
    if (res?.ok) { const d = await res.json(); setUsage(d.byCompany || []); }
    setLoading(false);
  }

  async function handleGenerate(companyId) {
    setGenerating(companyId);
    const res = await apiFetch('/super-admin/billing/periods/generate', {
      token, method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId, year, month }),
    });
    if (res?.ok) {
      const d = await res.json();
      setPeriods((prev) => {
        const idx = prev.findIndex((p) => p.companyId === companyId && p.year === year && p.month === month);
        return idx >= 0 ? prev.map((p, i) => i === idx ? d : p) : [...prev, d];
      });
    }
    setGenerating(null);
  }

  async function handleMarkPaid(id, current) {
    const status = current === 'paid' ? 'open' : 'paid';
    const res = await apiFetch(`/super-admin/billing/periods/${id}`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res?.ok) {
      const d = await res.json();
      setPeriods((prev) => prev.map((p) => p.id === id ? { ...p, ...d } : p));
    }
  }

  async function handleSavePlan(e) {
    e.preventDefault();
    setPlanSaving(true);
    const isNew = !planForm.id;
    const res = await apiFetch(isNew ? '/super-admin/billing/plans' : `/super-admin/billing/plans/${planForm.id}`, {
      token, method: isNew ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(planForm),
    });
    if (res?.ok) {
      const d = await res.json();
      setPlans((prev) => isNew ? [...prev, d] : prev.map((p) => p.id === d.id ? d : p));
      setPlanForm(null);
    }
    setPlanSaving(false);
  }

  async function handleDeletePlan(id) {
    if (!window.confirm('Remover este plano?')) return;
    const res = await apiFetch(`/super-admin/billing/plans/${id}`, { token, method: 'DELETE' });
    if (res?.ok) setPlans((prev) => prev.filter((p) => p.id !== id));
    else { const d = await res.json(); alert(d.error); }
  }

  async function handleSaveProvider(id, field, value) {
    setProvSaving(id + field);
    const res = await apiFetch(`/super-admin/providers/${id}`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: value }),
    });
    if (res?.ok) {
      const d = await res.json();
      setProviders((prev) => prev.map((p) => p.id === id ? d : p));
    }
    setProvSaving(null);
  }

  const periodsByCompany = companies.reduce((acc, c) => {
    acc[c.id] = periods.find((p) => p.companyId === c.id);
    return acc;
  }, {});

  return (
    <div style={s.page}>
      <h2 style={s.heading}>Cobrança</h2>

      <div style={s.tabs}>
        {[['periods','Faturamento'], ['usage','Consumo de tokens'], ['plans','Planos'], ['providers','Provedores']].map(([key, label]) => (
          <button key={key} style={{ ...s.tab, ...(tab === key ? s.tabActive : {}) }} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      {/* Month/year selector */}
      {(tab === 'periods' || tab === 'usage') && (
        <div style={s.periodSel}>
          <select style={s.sel} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={i+1} value={i+1}>{m}</option>)}
          </select>
          <select style={s.sel} value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[2024,2025,2026].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      )}

      {/* ── Faturamento ───────────────────────────────────────────── */}
      {tab === 'periods' && (
        <div style={s.tableWrap}>
          <table style={s.table}>
            <thead>
              <tr>
                {['Empresa','Plano','Assinatura','Uso','Total','Status','Ações'].map((h) => (
                  <th key={h} style={s.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={s.emptyTd}>Carregando...</td></tr>
              ) : companies.length === 0 ? (
                <tr><td colSpan={7} style={s.emptyTd}>Nenhuma empresa.</td></tr>
              ) : companies.map((c) => {
                const p = periodsByCompany[c.id];
                return (
                  <tr key={c.id} style={s.tr}>
                    <td style={s.td}><span style={{ fontWeight: 700 }}>{c.name}</span></td>
                    <td style={s.td}><span style={{ fontSize: 12, color: 'var(--text)' }}>{c.subscriptionPlan?.name || '—'}</span></td>
                    <td style={s.td}>{p ? fmtBRL(p.baseAmount) : '—'}</td>
                    <td style={s.td}>{p ? fmtBRL(p.usageAmount) : '—'}</td>
                    <td style={{ ...s.td, fontWeight: 700 }}>{p ? fmtBRL(p.totalAmount) : '—'}</td>
                    <td style={s.td}>
                      {p ? (
                        <span style={{ ...s.badge, color: p.status === 'paid' ? '#22c55e' : '#f59e0b', borderColor: p.status === 'paid' ? '#22c55e' : '#f59e0b' }}>
                          {p.status === 'paid' ? 'Pago' : 'Em aberto'}
                        </span>
                      ) : <span style={{ fontSize: 12, color: 'var(--text)' }}>Não gerado</span>}
                    </td>
                    <td style={{ ...s.td, display: 'flex', gap: 6 }}>
                      <button style={s.actionBtn} onClick={() => handleGenerate(c.id)} disabled={generating === c.id}>
                        {generating === c.id ? '...' : p ? 'Recalcular' : 'Gerar'}
                      </button>
                      {p && (
                        <button
                          style={{ ...s.actionBtn, ...(p.status === 'paid' ? s.unpayBtn : s.payBtn) }}
                          onClick={() => handleMarkPaid(p.id, p.status)}
                        >
                          {p.status === 'paid' ? 'Reabrir' : 'Marcar pago'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Consumo de tokens ─────────────────────────────────────── */}
      {tab === 'usage' && (
        <div style={s.tableWrap}>
          <table style={s.table}>
            <thead>
              <tr>
                {['Empresa','Transcrição (duração)','Normalização (tokens)','Prompt','Completion'].map((h) => (
                  <th key={h} style={s.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} style={s.emptyTd}>Carregando...</td></tr>
              ) : usage.length === 0 ? (
                <tr><td colSpan={5} style={s.emptyTd}>Sem consumo no período.</td></tr>
              ) : usage.map((u) => (
                <tr key={u.companyId} style={s.tr}>
                  <td style={s.td}><span style={{ fontWeight: 700 }}>{u.companyName}</span></td>
                  <td style={s.td}>{fmtDuration(u.transcriptionSeconds)}</td>
                  <td style={{ ...s.td, fontWeight: 600, color: u.normalizationTokens > 0 ? 'var(--accent)' : 'var(--text-h)' }}>{u.normalizationTokens.toLocaleString()}</td>
                  <td style={s.td}>{u.normalizationPromptTokens.toLocaleString()}</td>
                  <td style={s.td}>{u.normalizationCompletionTokens.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Planos ────────────────────────────────────────────────── */}
      {tab === 'plans' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={s.tableWrap}>
            <table style={s.table}>
              <thead>
                <tr>
                  {['Nome','Assinatura/mês','Transcrição (R$/min)','Normalização (R$/1k tokens)','Status',''].map((h) => (
                    <th key={h} style={s.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {plans.length === 0 ? (
                  <tr><td colSpan={6} style={s.emptyTd}>Nenhum plano.</td></tr>
                ) : plans.map((p) => (
                  <tr key={p.id} style={{ ...s.tr, ...(p.active ? {} : { opacity: 0.5 }) }}>
                    <td style={s.td}><span style={{ fontWeight: 700 }}>{p.name}</span></td>
                    <td style={s.td}>{fmtBRL(p.basePrice)}</td>
                    <td style={s.td}>{fmtBRL(p.transcriptionPricePerMin)}</td>
                    <td style={s.td}>{fmtBRL(p.normalizationPricePer1k)}</td>
                    <td style={s.td}>
                      <span style={{ ...s.badge, color: p.active ? '#22c55e' : '#ef4444', borderColor: p.active ? '#22c55e' : '#ef4444' }}>
                        {p.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td style={{ ...s.td, display: 'flex', gap: 6 }}>
                      <button style={s.actionBtn} onClick={() => setPlanForm({ ...p, basePrice: Number(p.basePrice), transcriptionPricePerMin: Number(p.transcriptionPricePerMin), normalizationPricePer1k: Number(p.normalizationPricePer1k) })}>Editar</button>
                      <button style={{ ...s.actionBtn, color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)' }} onClick={() => handleDeletePlan(p.id)}>✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!planForm ? (
            <button style={s.newBtn} onClick={() => setPlanForm({ name: '', basePrice: 0, transcriptionPricePerMin: 0, normalizationPricePer1k: 0 })}>+ Novo plano</button>
          ) : (
            <form onSubmit={handleSavePlan} style={s.planForm}>
              <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-h)' }}>{planForm.id ? 'Editar plano' : 'Novo plano'}</span>
              <div style={s.formGrid}>
                {[
                  ['name', 'Nome', 'text', 'Ex: Básico'],
                  ['basePrice', 'Assinatura (R$/mês)', 'number', '99.00'],
                  ['transcriptionPricePerMin', 'Transcrição (R$/min)', 'number', '0.05'],
                  ['normalizationPricePer1k', 'Normalização (R$/1k tokens)', 'number', '0.10'],
                ].map(([field, label, type, placeholder]) => (
                  <div key={field} style={s.formGroup}>
                    <label style={s.label}>{label}</label>
                    <input
                      style={s.input}
                      type={type}
                      step={type === 'number' ? '0.0001' : undefined}
                      placeholder={placeholder}
                      value={planForm[field]}
                      onChange={(e) => setPlanForm((f) => ({ ...f, [field]: type === 'number' ? e.target.value : e.target.value }))}
                    />
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button style={s.createBtn} type="submit" disabled={planSaving}>{planSaving ? 'Salvando...' : 'Salvar'}</button>
                <button style={{ ...s.createBtn, background: 'none', border: '1px solid var(--border)', color: 'var(--text)' }} type="button" onClick={() => setPlanForm(null)}>Cancelar</button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ── Provedores ────────────────────────────────────────────── */}
      {tab === 'providers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text)' }}>
            Defina os custos de referência para cálculo de margem. Os valores são usados para informação — o preço cobrado do cliente é definido no Plano.
          </p>
          {providers.map((prov) => (
            <ProviderCostCard key={prov.id} provider={prov} saving={provSaving} onSave={handleSaveProvider} />
          ))}
        </div>
      )}
    </div>
  );
}

function ProviderCostCard({ provider, saving, onSave }) {
  const [transcCost, setTranscCost] = useState(Number(provider.transcriptionCostPerMin));
  const [normCost,   setNormCost]   = useState(Number(provider.normalizationCostPer1k));
  const [enabled,    setEnabled]    = useState(provider.enabled);

  useEffect(() => {
    setTranscCost(Number(provider.transcriptionCostPerMin));
    setNormCost(Number(provider.normalizationCostPer1k));
    setEnabled(provider.enabled);
  }, [provider]);

  return (
    <div style={pcSt.card}>
      <div style={pcSt.header}>
        <span style={pcSt.name}>{provider.name}</span>
        <label style={pcSt.toggle}>
          <input type="checkbox" checked={enabled} onChange={(e) => { setEnabled(e.target.checked); onSave(provider.id, 'enabled', e.target.checked); }} />
          <span style={{ fontSize: 13, color: 'var(--text)' }}>{enabled ? 'Habilitado' : 'Desabilitado'}</span>
        </label>
      </div>
      <div style={pcSt.fields}>
        <div style={pcSt.field}>
          <label style={pcSt.label}>Custo transcrição (R$/min)</label>
          <div style={pcSt.inputRow}>
            <input style={pcSt.input} type="number" step="0.000001" value={transcCost} onChange={(e) => setTranscCost(e.target.value)} />
            <button style={pcSt.saveBtn} onClick={() => onSave(provider.id, 'transcriptionCostPerMin', transcCost)} disabled={saving === provider.id + 'transcriptionCostPerMin'}>Salvar</button>
          </div>
        </div>
        <div style={pcSt.field}>
          <label style={pcSt.label}>Custo normalização (R$/1k tokens)</label>
          <div style={pcSt.inputRow}>
            <input style={pcSt.input} type="number" step="0.000001" value={normCost} onChange={(e) => setNormCost(e.target.value)} />
            <button style={pcSt.saveBtn} onClick={() => onSave(provider.id, 'normalizationCostPer1k', normCost)} disabled={saving === provider.id + 'normalizationCostPer1k'}>Salvar</button>
          </div>
        </div>
      </div>
      <p style={{ margin: 0, fontSize: 11, color: 'var(--text)' }}>
        {provider.id === 'groq'
          ? 'Groq: transcrição atualmente gratuita. Normalização: ~$0.59/1M tokens (llama-3.3-70b).'
          : 'OpenAI: Whisper ~$0.006/min. Normalização: GPT-4o-mini ~$0.15/1M input + $0.60/1M output.'}
      </p>
    </div>
  );
}

const s = {
  page: { padding: '32px', display: 'flex', flexDirection: 'column', gap: 20, textAlign: 'left', maxWidth: 1100 },
  heading: { margin: 0, fontSize: 28, fontWeight: 600, color: 'var(--text-h)' },
  tabs: { display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', paddingBottom: 0 },
  tab: { padding: '8px 18px', borderRadius: '8px 8px 0 0', border: '1px solid transparent', background: 'none', color: 'var(--text)', fontSize: 14, cursor: 'pointer', marginBottom: -1 },
  tabActive: { background: 'var(--bg)', borderColor: 'var(--border)', borderBottomColor: 'var(--bg)', color: 'var(--accent)', fontWeight: 600 },
  periodSel: { display: 'flex', gap: 8 },
  sel: { padding: '6px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13 },
  tableWrap: { borderRadius: 12, border: '1px solid var(--border)', overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
  th: { padding: '10px 14px', textAlign: 'left', borderBottom: '2px solid var(--border)', color: 'var(--text)', fontWeight: 600, fontSize: 12, background: 'var(--code-bg)', whiteSpace: 'nowrap' },
  tr: { borderBottom: '1px solid var(--border)' },
  td: { padding: '11px 14px', color: 'var(--text-h)', verticalAlign: 'middle' },
  emptyTd: { padding: '24px 14px', textAlign: 'center', color: 'var(--text)', fontSize: 13 },
  badge: { fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20, border: '1px solid' },
  actionBtn: { padding: '4px 12px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 12, cursor: 'pointer' },
  payBtn: { borderColor: 'rgba(34,197,94,0.4)', color: '#22c55e' },
  unpayBtn: { borderColor: 'rgba(239,68,68,0.3)', color: '#ef4444' },
  newBtn: { alignSelf: 'flex-start', padding: '8px 20px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer' },
  planForm: { display: 'flex', flexDirection: 'column', gap: 12, padding: '20px 24px', border: '1px dashed var(--border)', borderRadius: 12 },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 },
  formGroup: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 12, fontWeight: 600, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.4px' },
  input: { padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13 },
  createBtn: { padding: '8px 24px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer' },
};

const pcSt = {
  card: { padding: '16px 20px', borderRadius: 12, border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  name: { fontWeight: 700, fontSize: 16, color: 'var(--text-h)' },
  toggle: { display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' },
  fields: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 12, fontWeight: 600, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.4px' },
  inputRow: { display: 'flex', gap: 6 },
  input: { flex: 1, padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13 },
  saveBtn: { padding: '7px 14px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' },
};
