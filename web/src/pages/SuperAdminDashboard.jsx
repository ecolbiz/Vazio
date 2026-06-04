import { useEffect, useState } from 'react';
import {
  CartesianGrid, Legend, Line, LineChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { apiFetch } from '../lib/api';

const PERIODS = [
  { key: 'day',      label: 'Dia' },
  { key: 'week',     label: 'Semana' },
  { key: 'month',    label: 'Mês' },
  { key: 'quarter',  label: 'Trimestre' },
  { key: 'semester', label: 'Semestre' },
  { key: 'year',     label: 'Ano' },
];

const DATE_FMT = {
  day:      (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  week:     (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
  month:    (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
  quarter:  (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
  semester: (d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }),
  year:     (d) => new Date(d).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }),
};

function fmtMB(bytes) {
  if (!bytes) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb < 1 ? `${(mb * 1024).toFixed(0)} KB` : `${mb.toFixed(1)} MB`;
}

function fmtDuration(seconds) {
  if (!seconds) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

function StatCard({ label, value, sub, accent }) {
  return (
    <div style={{ ...s.card, ...(accent ? { borderColor: accent, background: `${accent}0d` } : {}) }}>
      <span style={s.cardValue}>{value}</span>
      <span style={s.cardLabel}>{label}</span>
      {sub && <span style={s.cardSub}>{sub}</span>}
    </div>
  );
}

export default function SuperAdminDashboard({ token }) {
  const [period, setPeriod] = useState('month');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  async function load(p = period) {
    setLoading(true);
    const res = await apiFetch(`/super-admin/stats?period=${p}`, { token });
    if (res && res.ok) setData(await res.json());
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function selectPeriod(p) {
    setPeriod(p);
    load(p);
  }

  const { totals, byCompany, evolution } = data || { totals: {}, byCompany: [], evolution: [] };
  const fmt = DATE_FMT[period];

  return (
    <div style={s.page}>
      <div style={s.topRow}>
        <h2 style={s.heading}>Dashboard</h2>
        <div style={s.periodRow}>
          {PERIODS.map((p) => (
            <button
              key={p.key}
              style={{ ...s.periodBtn, ...(period === p.key ? s.periodBtnActive : {}) }}
              onClick={() => selectPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div style={s.cards}>
        <StatCard label="Empresas ativas"  value={totals.companies  ?? '—'} accent="#6366f1" />
        <StatCard label="Gravações"        value={totals.audios     ?? '—'} />
        <StatCard label="Transcritas"      value={totals.transcribed ?? '—'} />
        <StatCard label="Auditadas"        value={totals.audited    ?? '—'} accent="#22c55e" />
        <StatCard label="Com webhook"      value={totals.withWebhook ?? '—'} accent="#f59e0b" />
        <StatCard label="Sem auditoria"    value={(totals.transcribed - totals.audited) || 0} accent="#ef4444" />
        <StatCard label="Volume de áudio"  value={fmtMB(totals.totalBytes)} />
        <StatCard label="Duração total"    value={fmtDuration(totals.totalDurationSeconds)} />
      </div>

      {/* Evolution chart */}
      <div style={s.chartBox}>
        <span style={s.sectionTitle}>Evolução de uso</span>
        {loading ? (
          <div style={s.chartEmpty}>Carregando...</div>
        ) : evolution.length === 0 ? (
          <div style={s.chartEmpty}>Sem dados no período.</div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={evolution} margin={{ top: 8, right: 24, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" tickFormatter={fmt} tick={{ fontSize: 11, fill: 'var(--text)' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text)' }} width={32} />
              <Tooltip
                formatter={(v, n) => [v, n === 'audios' ? 'Gravações' : 'Auditadas']}
                labelFormatter={fmt}
                contentStyle={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }}
              />
              <Legend formatter={(v) => v === 'audios' ? 'Gravações' : 'Auditadas'} />
              <Line type="monotone" dataKey="audios"  stroke="#6366f1" strokeWidth={2} dot={false} name="audios" />
              <Line type="monotone" dataKey="audited" stroke="#22c55e" strokeWidth={2} dot={false} name="audited" />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Per-company table */}
      <div style={s.tableSection}>
        <span style={s.sectionTitle}>Por empresa</span>
        <div style={s.tableWrap}>
          <table style={s.table}>
            <thead>
              <tr>
                {['Empresa', 'Status', 'Gravações', 'Transcritas', 'Auditadas', 'Com webhook', 'Sem auditoria', 'Duração', 'Volume'].map((h) => (
                  <th key={h} style={s.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} style={{ ...s.td, textAlign: 'center', color: 'var(--text)' }}>Carregando...</td></tr>
              ) : byCompany.length === 0 ? (
                <tr><td colSpan={8} style={{ ...s.td, textAlign: 'center', color: 'var(--text)' }}>Nenhuma empresa.</td></tr>
              ) : byCompany.map((c) => (
                <tr key={c.companyId} style={{ ...s.tr, ...(c.active ? {} : { opacity: 0.5 }) }}>
                  <td style={s.td}><span style={s.companyName}>{c.companyName}</span></td>
                  <td style={s.td}>
                    <span style={{ ...s.badge, color: c.active ? '#22c55e' : '#ef4444', borderColor: c.active ? '#22c55e' : '#ef4444' }}>
                      {c.active ? 'Ativa' : 'Inativa'}
                    </span>
                  </td>
                  <td style={s.td}>{c.audios}</td>
                  <td style={s.td}>{c.transcribed}</td>
                  <td style={{ ...s.td, color: c.audited > 0 ? '#22c55e' : 'var(--text-h)' }}>{c.audited}</td>
                  <td style={{ ...s.td, color: c.withWebhook > 0 ? '#f59e0b' : 'var(--text-h)' }}>{c.withWebhook}</td>
                  <td style={{ ...s.td, color: c.unaudited > 0 ? '#ef4444' : 'var(--text-h)' }}>{c.unaudited}</td>
                  <td style={s.td}>{fmtDuration(c.totalDurationSeconds)}</td>
                  <td style={s.td}>{fmtMB(c.totalBytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const s = {
  page: { padding: '32px', display: 'flex', flexDirection: 'column', gap: 24, textAlign: 'left' },
  topRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 },
  heading: { margin: 0, fontSize: 28, fontWeight: 600, color: 'var(--text-h)' },
  periodRow: { display: 'flex', gap: 4 },
  periodBtn: { padding: '5px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' },
  periodBtnActive: { background: 'var(--accent-bg)', color: 'var(--accent)', borderColor: 'var(--accent)', fontWeight: 600 },
  cards: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 },
  card: { display: 'flex', flexDirection: 'column', gap: 4, padding: '16px 18px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' },
  cardValue: { fontSize: 28, fontWeight: 700, color: 'var(--text-h)', lineHeight: 1 },
  cardLabel: { fontSize: 12, color: 'var(--text)', fontWeight: 500 },
  cardSub: { fontSize: 11, color: 'var(--text)', opacity: 0.7 },
  chartBox: { display: 'flex', flexDirection: 'column', gap: 12, padding: '20px 24px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg)' },
  chartEmpty: { height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text)', fontSize: 14 },
  tableSection: { display: 'flex', flexDirection: 'column', gap: 12 },
  sectionTitle: { fontSize: 13, fontWeight: 700, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.5px' },
  tableWrap: { borderRadius: 12, border: '1px solid var(--border)', overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
  th: { padding: '10px 16px', textAlign: 'left', borderBottom: '2px solid var(--border)', color: 'var(--text)', fontWeight: 600, fontSize: 12, background: 'var(--code-bg)', whiteSpace: 'nowrap' },
  tr: { borderBottom: '1px solid var(--border)' },
  td: { padding: '11px 16px', color: 'var(--text-h)', verticalAlign: 'middle', fontWeight: 500 },
  companyName: { fontWeight: 700 },
  badge: { fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, border: '1px solid' },
};
