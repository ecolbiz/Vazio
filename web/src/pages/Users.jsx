import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

function fmt(iso) {
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function RoleBadge({ role }) {
  const isAdmin = role === 'ADMIN';
  return (
    <span style={{ ...s.badge, color: isAdmin ? '#8b5cf6' : 'var(--text)', borderColor: isAdmin ? '#8b5cf6' : 'var(--border)' }}>
      {isAdmin ? 'Admin' : 'Usuário'}
    </span>
  );
}

function CpcBadge({ name }) {
  return <span style={s.cpcBadge}>{name}</span>;
}

export default function Users({ token, currentUserId }) {
  const [users, setUsers] = useState([]);
  const [allCpcs, setAllCpcs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState({});
  const [editCpcIds, setEditCpcIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [reactivatingId, setReactivatingId] = useState(null);
  const [reactivateEmail, setReactivateEmail] = useState('');
  const [reactivateError, setReactivateError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'USER' });
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  async function load() {
    setLoading(true);
    const [resUsers, resCpcs] = await Promise.all([
      apiFetch('/admin/users', { token }),
      apiFetch('/keyword-sets', { token }),
    ]);
    if (resUsers) setUsers((await resUsers.json()) || []);
    if (resCpcs) setAllCpcs((await resCpcs.json()) || []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function startEdit(u) {
    setEditingId(u.id);
    setEditData({ name: u.name, email: u.email, role: u.role, password: '' });
    setEditCpcIds((u.keywordSets || []).map((r) => r.keywordSet?.id ?? r.id));
  }

  function toggleCpc(id) {
    setEditCpcIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  }

  async function handleUpdate(id) {
    setSaving(true);
    const body = { name: editData.name, email: editData.email, role: editData.role };
    if (editData.password) body.password = editData.password;

    const [resUser, resCpcs] = await Promise.all([
      apiFetch(`/admin/users/${id}`, {
        token, method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      apiFetch(`/admin/users/${id}/keyword-sets`, {
        token, method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keywordSetIds: editCpcIds }),
      }),
    ]);

    if (resUser?.ok) {
      const updated = await resUser.json();
      const cpcs = resCpcs?.ok ? await resCpcs.json() : [];
      setUsers((prev) => prev.map((u) => u.id === id
        ? { ...updated, keywordSets: cpcs.map((ks) => ({ keywordSet: ks })) }
        : u
      ));
      setEditingId(null);
    }
    setSaving(false);
  }

  async function handleDeactivate(u) {
    if (!window.confirm(`Desativar "${u.name}"? O e-mail será liberado e o usuário não poderá mais fazer login.`)) return;
    setTogglingId(u.id);
    const res = await apiFetch(`/admin/users/${u.id}`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: false }),
    });
    if (res && res.ok) {
      const updated = await res.json();
      setUsers((prev) => prev.map((x) => x.id === u.id ? { ...x, ...updated } : x));
    }
    setTogglingId(null);
  }

  async function handleReactivate(u) {
    setReactivateError('');
    if (!reactivateEmail) { setReactivateError('Informe o novo e-mail.'); return; }
    setTogglingId(u.id);
    const res = await apiFetch(`/admin/users/${u.id}`, {
      token, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: true, email: reactivateEmail }),
    });
    if (res) {
      const data = await res.json();
      if (!res.ok) { setReactivateError(data.error || 'Erro ao reativar.'); }
      else {
        setUsers((prev) => prev.map((x) => x.id === u.id ? { ...x, ...data } : x));
        setReactivatingId(null);
        setReactivateEmail('');
      }
    }
    setTogglingId(null);
  }

  async function handleDelete(u) {
    if (!window.confirm(`Remover o usuário "${u.name}"?`)) return;
    setDeletingId(u.id);
    const res = await apiFetch(`/admin/users/${u.id}`, { token, method: 'DELETE' });
    if (res && (res.ok || res.status === 204)) setUsers((prev) => prev.filter((x) => x.id !== u.id));
    setDeletingId(null);
  }

  async function handleCreate(e) {
    e.preventDefault();
    setFormError('');
    if (!form.name || !form.email || !form.password) { setFormError('Preencha todos os campos.'); return; }
    setCreating(true);
    const res = await apiFetch('/admin/users', {
      token, method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    if (res) {
      const data = await res.json();
      if (!res.ok) setFormError(data.error || 'Erro ao criar usuário.');
      else { setUsers((prev) => [...prev, { ...data, keywordSets: [] }]); setForm({ name: '', email: '', password: '', role: 'USER' }); }
    }
    setCreating(false);
  }

  return (
    <div style={s.page}>
      <h2 style={s.heading}>Usuários</h2>

      <div style={s.tableWrap}>
        <table style={s.table}>
          <thead>
            <tr>
              {['Nome', 'E-mail', 'Perfil', 'Status', 'CPCs associados', 'Criado em', ''].map((h) => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ ...s.td, textAlign: 'center', color: 'var(--text)' }}>Carregando...</td></tr>
            ) : users.map((u) => (
              <tr key={u.id} style={s.tr}>
                {editingId === u.id ? (
                  <td colSpan={7} style={s.td}>
                    <div style={s.editBlock}>
                      <div style={s.editRow}>
                        <input style={s.input} placeholder="Nome" value={editData.name} onChange={(e) => setEditData((d) => ({ ...d, name: e.target.value }))} />
                        <input style={s.input} placeholder="E-mail" value={editData.email} onChange={(e) => setEditData((d) => ({ ...d, email: e.target.value }))} />
                        <input style={s.input} type="password" placeholder="Nova senha (opcional)" value={editData.password} onChange={(e) => setEditData((d) => ({ ...d, password: e.target.value }))} />
                        <select style={s.select} value={editData.role} onChange={(e) => setEditData((d) => ({ ...d, role: e.target.value }))}>
                          <option value="USER">Usuário</option>
                          <option value="ADMIN">Admin</option>
                        </select>
                      </div>
                      <div style={s.cpcSection}>
                        <span style={s.cpcLabel}>CPCs associados</span>
                        <div style={s.cpcCheckList}>
                          {allCpcs.length === 0 && <span style={{ fontSize: 12, color: 'var(--text)' }}>Nenhum CPC criado.</span>}
                          {allCpcs.map((cpc) => (
                            <label key={cpc.id} style={s.cpcCheckRow}>
                              <input
                                type="checkbox"
                                checked={editCpcIds.includes(cpc.id)}
                                onChange={() => toggleCpc(cpc.id)}
                              />
                              <span style={s.cpcCheckName}>{cpc.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button style={s.saveBtn} onClick={() => handleUpdate(u.id)} disabled={saving}>Salvar</button>
                        <button style={s.cancelBtn} onClick={() => setEditingId(null)}>Cancelar</button>
                      </div>
                    </div>
                  </td>
                ) : (
                  <>
                    <td style={{ ...s.td, opacity: u.active === false ? 0.5 : 1 }}>
                      <span style={s.userName}>{u.name}</span>
                      {u.id === currentUserId && <span style={s.youBadge}>você</span>}
                    </td>
                    <td style={{ ...s.td, opacity: u.active === false ? 0.5 : 1 }}>
                      <span style={s.email}>{u.email}</span>
                    </td>
                    <td style={s.td}><RoleBadge role={u.role} /></td>
                    <td style={s.td}>
                      {u.active === false
                        ? <span style={{ ...s.statusBadge, color: '#ef4444', borderColor: '#ef4444' }}>Inativo</span>
                        : <span style={{ ...s.statusBadge, color: '#22c55e', borderColor: '#22c55e' }}>Ativo</span>}
                    </td>
                    <td style={s.td}>
                      <div style={s.cpcList}>
                        {(u.keywordSets || []).length === 0
                          ? <span style={{ fontSize: 12, color: 'var(--text)', opacity: 0.4 }}>—</span>
                          : (u.keywordSets || []).map((r) => {
                              const ks = r.keywordSet ?? r;
                              return <CpcBadge key={ks.id} name={ks.name} />;
                            })}
                      </div>
                    </td>
                    <td style={s.td}><span style={s.date}>{fmt(u.createdAt)}</span></td>
                    <td style={{ ...s.td, whiteSpace: 'nowrap' }}>
                      {u.active !== false && (
                        <button style={s.editBtn} onClick={() => startEdit(u)}>Editar</button>
                      )}
                      {u.id !== currentUserId && (
                        u.active === false ? (
                          reactivatingId === u.id ? (
                            <span style={s.reactivateInline}>
                              <input
                                style={s.reactivateInput}
                                placeholder="Novo e-mail"
                                type="email"
                                value={reactivateEmail}
                                onChange={(e) => { setReactivateEmail(e.target.value); setReactivateError(''); }}
                              />
                              {reactivateError && <span style={s.reactivateError}>{reactivateError}</span>}
                              <button style={s.saveBtn} onClick={() => handleReactivate(u)} disabled={togglingId === u.id}>
                                {togglingId === u.id ? '...' : 'Confirmar'}
                              </button>
                              <button style={s.cancelBtn} onClick={() => { setReactivatingId(null); setReactivateEmail(''); setReactivateError(''); }}>Cancelar</button>
                            </span>
                          ) : (
                            <button style={s.activateBtn} onClick={() => { setReactivatingId(u.id); setReactivateEmail(''); setReactivateError(''); }}>
                              Reativar
                            </button>
                          )
                        ) : (
                          <button style={s.deactivateBtn} onClick={() => handleDeactivate(u)} disabled={togglingId === u.id}>
                            {togglingId === u.id ? '...' : 'Desativar'}
                          </button>
                        )
                      )}
                      {u.id !== currentUserId && u.active !== false && (
                        <button style={s.deleteBtn} onClick={() => handleDelete(u)} disabled={deletingId === u.id}>
                          {deletingId === u.id ? '...' : '✕'}
                        </button>
                      )}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleCreate} style={s.form}>
        <span style={s.formTitle}>Novo usuário</span>
        {formError && <span style={s.formError}>{formError}</span>}
        <div style={s.formRow}>
          <input style={s.input} placeholder="Nome" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <input style={s.input} placeholder="E-mail" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <input style={s.input} placeholder="Senha" type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
          <select style={s.select} value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
            <option value="USER">Usuário</option>
            <option value="ADMIN">Admin</option>
          </select>
          <button style={s.createBtn} type="submit" disabled={creating}>
            {creating ? 'Criando...' : '+ Criar'}
          </button>
        </div>
      </form>
    </div>
  );
}

const s = {
  page: { padding: '32px', display: 'flex', flexDirection: 'column', gap: 24, textAlign: 'left', maxWidth: 960 },
  heading: { margin: 0, fontSize: 28, fontWeight: 600, color: 'var(--text-h)' },
  tableWrap: { borderRadius: 12, border: '1px solid var(--border)', overflowX: 'auto' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 14 },
  th: { padding: '10px 16px', textAlign: 'left', borderBottom: '2px solid var(--border)', color: 'var(--text)', fontWeight: 600, fontSize: 12, background: 'var(--code-bg)', whiteSpace: 'nowrap' },
  tr: { borderBottom: '1px solid var(--border)' },
  td: { padding: '12px 16px', color: 'var(--text-h)', verticalAlign: 'middle' },
  badge: { fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20, border: '1px solid' },
  userName: { fontWeight: 600 },
  youBadge: { marginLeft: 6, fontSize: 10, padding: '1px 6px', borderRadius: 10, background: 'var(--accent-bg)', color: 'var(--accent)', fontWeight: 600 },
  email: { fontSize: 13, color: 'var(--text)' },
  date: { fontSize: 13, color: 'var(--text)' },
  cpcList: { display: 'flex', flexWrap: 'wrap', gap: 4 },
  cpcBadge: { fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, background: 'var(--accent-bg)', color: 'var(--accent)', border: '1px solid var(--accent)', whiteSpace: 'nowrap' },
  editBlock: { display: 'flex', flexDirection: 'column', gap: 12, padding: '4px 0' },
  editRow: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  cpcSection: { display: 'flex', flexDirection: 'column', gap: 6 },
  cpcLabel: { fontSize: 12, fontWeight: 600, color: 'var(--text)', textTransform: 'uppercase', letterSpacing: '0.4px' },
  cpcCheckList: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  cpcCheckRow: { display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer' },
  cpcCheckName: { fontSize: 13, color: 'var(--text-h)' },
  input: { padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13, flex: 1, minWidth: 120 },
  select: { padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 13, cursor: 'pointer' },
  editBtn: { padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 12, cursor: 'pointer', marginRight: 4 },
  saveBtn: { padding: '6px 16px', borderRadius: 6, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 13, cursor: 'pointer' },
  cancelBtn: { padding: '6px 14px', borderRadius: 6, border: '1px solid var(--border)', background: 'none', color: 'var(--text)', fontSize: 13, cursor: 'pointer' },
  deleteBtn: { padding: '4px 8px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.3)', background: 'none', color: '#ef4444', fontSize: 12, cursor: 'pointer' },
  deactivateBtn: { padding: '4px 10px', borderRadius: 6, border: '1px solid rgba(239,68,68,0.35)', background: 'none', color: '#ef4444', fontSize: 12, cursor: 'pointer', marginRight: 4 },
  activateBtn: { padding: '4px 10px', borderRadius: 6, border: '1px solid rgba(34,197,94,0.4)', background: 'none', color: '#22c55e', fontSize: 12, fontWeight: 600, cursor: 'pointer', marginRight: 4 },
  statusBadge: { fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 20, border: '1px solid' },
  reactivateInline: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  reactivateInput: { padding: '4px 8px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--bg)', color: 'var(--text-h)', fontSize: 12, minWidth: 160 },
  reactivateError: { fontSize: 11, color: '#ef4444' },
  form: { display: 'flex', flexDirection: 'column', gap: 10, padding: '16px 18px', border: '1px dashed var(--border)', borderRadius: 12 },
  formTitle: { fontWeight: 600, fontSize: 14, color: 'var(--text-h)' },
  formRow: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  formError: { fontSize: 13, color: '#ef4444' },
  createBtn: { padding: '7px 20px', borderRadius: 8, border: 'none', background: 'var(--accent)', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' },
};
