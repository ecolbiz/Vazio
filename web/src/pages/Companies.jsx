import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

function fmt(iso) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const PROVIDERS = ['groq', 'openai'];

export default function Companies({ token }) {
  const [companies, setCompanies] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: '', adminName: '', adminEmail: '', adminPassword: '' });
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [companyUsers, setCompanyUsers] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', subscriptionPlanId: '', allowedProviders: [] });
  const [editSaving, setEditSaving] = useState(false);

  async function load() {
    setLoading(true);
    const [cRes, pRes] = await Promise.all([
      apiFetch('/super-admin/companies', { token }),
      apiFetch('/super-admin/billing/plans', { token }),
    ]);
    if (cRes && cRes.ok) setCompanies(await cRes.json());
    if (pRes && pRes.ok) setPlans(await pRes.json());
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function startEdit(c) {
    setEditingId(c.id);
    setEditForm({
      name: c.name,
      subscriptionPlanId: c.subscriptionPlanId || '',
      allowedProviders: Array.isArray(c.allowedProviders) ? c.allowedProviders : ['groq', 'openai'],
    });
  }

  async function handleEdit(e) {
    e.preventDefault();
    setEditSaving(true);
    const res = await apiFetch(`/super-admin/companies/${editingId}`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editForm.name,
        subscriptionPlanId: editForm.subscriptionPlanId || null,
        allowedProviders: editForm.allowedProviders,
      }),
    });
    if (res && res.ok) {
      const updated = await res.json();
      setCompanies((prev) => prev.map((c) => c.id === editingId ? { ...c, ...updated } : c));
      setEditingId(null);
    }
    setEditSaving(false);
  }

  function toggleAllowedProvider(p) {
    setEditForm((f) => {
      const has = f.allowedProviders.includes(p);
      const next = has ? f.allowedProviders.filter((x) => x !== p) : [...f.allowedProviders, p];
      return { ...f, allowedProviders: next.length ? next : f.allowedProviders };
    });
  }

  async function handleToggleActive(company) {
    setToggling(company.id);
    const res = await apiFetch(`/super-admin/companies/${company.id}`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !company.active }),
    });
    if (res && res.ok) {
      const updated = await res.json();
      setCompanies((prev) => prev.map((c) => c.id === company.id ? { ...c, ...updated } : c));
    }
    setToggling(null);
  }

  async function handleCreate(e) {
    e.preventDefault();
    setFormError('');
    if (!form.name || !form.adminName || !form.adminEmail || !form.adminPassword) {
      setFormError('Preencha todos os campos.');
      return;
    }
    setCreating(true);
    const res = await apiFetch('/super-admin/companies', {
      token, method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res) {
      const data = await res.json();
      if (!res.ok) setFormError(data.error || 'Erro ao criar empresa.');
      else {
        setCompanies((prev) => [...prev, { ...data.company, _count: { users: 1, audios: 0 } }]);
        setForm({ name: '', adminName: '', adminEmail: '', adminPassword: '' });
        setShowForm(false);
      }
    }
    setCreating(false);
  }

  async function loadUsers(companyId) {
    if (expandedId === companyId) { setExpandedId(null); return; }
    setExpandedId(companyId);
    if (companyUsers[companyId]) return;
    const res = await apiFetch(`/super-admin/companies/${companyId}/users`, { token });
    if (res && res.ok) {
      const users = await res.json();
      setCompanyUsers((prev) => ({ ...prev, [companyId]: users }));
    }
  }

  return (
    <div style={s.page}>
      <div style={s.header}>
        <h2 style={s.heading}>Empresas</h2>
        <button style={s.newBtn} onClick={() => setShowForm((v) => !v)}>
          {showForm ? 'Cancelar' : '+ Nova empresa'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} style={s.form}>
          <span style={s.formTitle}>Nova empresa</span>
          {formError && <span style={s.formError}>{formError}</span>}
          <div style={s.formGrid}>
            <div style={s.formGroup}>
              <label style={s.label}>Nome da empresa</label>
              <input style={s.input} placeholder="Acme Corp" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </div>
            <div style={s.formGroup}>
              <label style={s.label}>Nome do admin</label>
              <input style={s.input} placeholder="João Silva" value={form.adminName} onChange={(e) => setForm((f) => ({ ...f, adminName: e.target.value }))} />
            </div>
            <div style={s.formGroup}>
              <label style={s.label}>E-mail do admin</label>
              <input style={s.input} type="email" placeholder="admin@empresa.com" value={form.adminEmail} onChange={(e) => setForm((f) => ({ ...f, adminEmail: e.target.value }))} />
            </div>
            <div style={s.formGroup}>
              <label style={s.label}>Senha inicial</label>
              <input style={s.input} type="password" placeholder="Senha temporária" value={form.adminPassword} onChange={(e) => setForm((f) => ({ ...f, adminPassword: e.target.value }))} />
            </div>
          </div>
          <div>
            <button style={s.createBtn} type="submit" disabled={creating}>{creating ? 'Criando...' : 'Criar empresa'}</button>
          </div>
        </form>
      )}

      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>
              {['Empresa', 'Plano', 'Status', 'Usuários', 'Gravações', 'Criado em', ''].map((h) => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ ...s.td, textAlign: 'center' }}>Carregando...</td></tr>
            ) : companies.map((c) => (
              <>
                <tr key={c.id} style={{ ...s.tr, ...(c.active ? {} : s.trInactive) }}>
                  <td style={s.td}><span style={s.companyName}>{c.name}</span></td>
                  <td style={s.td}>
                    <span style={{ fontSize: 12, color: c.subscriptionPlan ? 'var(--accent)' : 'var(--text)' }}>
                      {c.subscriptionPlan?.name || '—'}
                    </span>
                  </td>
                  <td style={s.td}>
                    <span style={{ ...s.badge, color: c.active ? '#22c55e' : '#ef4444', borderColor: c.active ? '#22c55e' : '#ef4444' }}>
                      {c.active ? 'Ativa' : 'Inativa'}
                    </span>
                  </td>
                  <td style={s.td}>{c._count.users}</td>
                  <td style={s.td}>{c._count.audios}</td>
                  <td style={s.td}><span style={s.date}>{fmt(c.createdAt)}</span></td>
                  <td style={{ ...s.td, whiteSpace: 'nowrap', display: 'flex', gap: 6 }}>
                    <button style={s.usersBtn} onClick={() => loadUsers(c.id)}>
                      {expandedId === c.id ? '▲ Usuários' : '▼ Usuários'}
                    </button>
                    <button style={s.usersBtn} onClick={() => startEdit(c)}>Editar</button>
                    <button
                      style={{ ...s.toggleBtn, ...(c.active ? s.deactivateBtn : s.activateBtn) }}
                      onClick={() => handleToggleActive(c)}
                      disabled={toggling === c.id}
                    >
                      {toggling === c.id ? '...' : c.active ? 'Desativar' : 'Ativar'}
                    </button>
                  </td>
                </tr>
                {editingId === c.id && (
                  <tr key={c.id + '-edit'}>
                    <td colSpan={7} style={{ ...s.expandedTd, padding: '16px 24px' }}>
                      <form onSubmit={handleEdit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                        <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-h)' }}>Editar empresa</span>
                        <div style={s.formGrid}>
                          <div style={s.formGroup}>
                            <label style={s.label}>Nome</label>
                            <input style={s.input} value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />
                          </div>
                          <div style={s.formGroup}>
                            <label style={s.label}>Plano</label>
                            <select style={s.input} value={editForm.subscriptionPlanId} onChange={(e) => setEditForm((f) => ({ ...f, subscriptionPlanId: e.target.value }))}>
                              <option value="">Sem plano</option>
                              {plans.filter((p) => p.active).map((p) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                          </div>
                          <div style={s.formGroup}>
                            <label style={s.label}>Provedores visíveis</label>
                            <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
                              {PROVIDERS.map((p) => (
                                <label key={p} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                                  <input
                                    type="checkbox"
                                    checked={editForm.allowedProviders.includes(p)}
                                    onChange={() => toggleAllowedProvider(p)}
                                  />
                                  {p === 'groq' ? 'Groq' : 'OpenAI'}
                                </label>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button style={s.createBtn} type="submit" disabled={editSaving}>{editSaving ? 'Salvando...' : 'Salvar'}</button>
                          <button style={{ ...s.createBtn, background: 'none', border: '1px solid var(--border)', color: 'var(--text)' }} type="button" onClick={() => setEditingId(null)}>Cancelar</button>
                        </div>
                      </form>
                    </td>
                  </tr>
                )}
                {expandedId === c.id && (
                  <tr key={c.id + '-users'}>
                    <td colSpan={7} style={s.expandedTd}>
                      {!companyUsers[c.id] ? (
                        <span style={{ color: 'var(--text)', fontSize: 13 }}>Carregando usuários...</span>
                      ) : companyUsers[c.id].length === 0 ? (
                        <span style={{ color: 'var(--text)', fontSize: 13 }}>Nenhum usuário.</span>
                      ) : (
                        <table style={{ ...s.table, margin: 0 }}>
                          <thead>
                            <tr>
                              {['Nome', 'E-mail', 'Perfil', 'Status', 'Criado em'].map((h) => (
                                <th key={h} style={{ ...s.th, background: 'transparent' }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {companyUsers[c.id].map((u) => (
                              <tr key={u.id}>
                                <td style={s.td}>{u.name}</td>
                                <td style={s.td}><span style={s.email}>{u.email}</span></td>
                                <td style={s.td}>
                                  <span style={{ ...s.badge, color: u.role === 'ADMIN' ? '#8b5cf6' : 'var(--text)', borderColor: u.role === 'ADMIN' ? '#8b5cf6' : 'var(--border)' }}>
                                    {u.role === 'ADMIN' ? 'Admin' : 'Usuário'}
                                  </span>
                                </td>
                                <td style={s.td}>
                                  <span style={{ ...s.badge, color: u.active ? '#22c55e' : '#ef4444', borderColor: u.active ? '#22c55e' : '#ef4444' }}>
                                    {u.active ? 'Ativo' : 'Inativo'}
                                  </span>
                                </td>
                                <td style={s.td}><span style={s.date}>{fmt(u.createdAt)}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </td>
                  </tr>
                )}
              </>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const s = {
  page: { padding: '32px', display: 'flex', flexDirection: 'column', gap: 24, textAlign: 'left', maxWidth: 1000 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between' },
  heading: { margin: 0, fontSize: 28, fontWeight: 600, color: 'var(--text-h)' },
  newBtn: { padding: '8px 20px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer' },
  form: { display: 'flex', flexDirection: 'column', gap: 16, padding: '20px 24px', border: '1px dashed var(--border)', borderRadius: 12 },
  formTitle: { fontWeight: 600, fontSize: 15, color: 'var(--text-h)' },
  formError: { fontSize: 13, color: '#ef4444' },
  formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 },
  formGroup: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 12, fontWeight: 600, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.4px' },
  input: { padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13 },
  createBtn: { padding: '8px 24px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 14, fontWeight: 600, cursor: 'pointer' },
  tableWrap: { borderRadius: 12, border: '1px solid var(--border)', overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
  th: { padding: '10px 16px', textAlign: 'left', borderBottom: '2px solid var(--border)', color: 'var(--text)', fontWeight: 600, fontSize: 12, background: 'var(--code-bg)', whiteSpace: 'nowrap' },
  tr: { borderBottom: '1px solid var(--border)' },
  trInactive: { opacity: 0.55 },
  td: { padding: '12px 16px', color: 'var(--text-h)', verticalAlign: 'middle' },
  expandedTd: { padding: '0 0 0 32px', borderBottom: '2px solid var(--border)', background: 'var(--code-bg)' },
  companyName: { fontWeight: 700, fontSize: 15 },
  date: { fontSize: 13, color: 'var(--text)' },
  email: { fontSize: 13, color: 'var(--text)' },
  badge: { fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20, border: '1px solid' },
  usersBtn: { padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 12, cursor: 'pointer' },
  toggleBtn: { padding: '4px 10px', borderRadius: 6, border: '1px solid', fontSize: 12, cursor: 'pointer', background: 'none' },
  deactivateBtn: { borderColor: 'rgba(239,68,68,0.4)', color: '#ef4444' },
  activateBtn: { borderColor: 'rgba(34,197,94,0.4)', color: '#22c55e' },
};
