const bcrypt = require('bcryptjs');
const prisma = require('../utils/prisma');

const SELECT = { id: true, name: true, email: true, role: true, active: true, createdAt: true };
const KS_INCLUDE = { keywordSets: { include: { keywordSet: { select: { id: true, name: true } } } } };

exports.list = async (req, res) => {
  const where = req.user.role !== 'SUPER_ADMIN' ? { companyId: req.user.companyId } : {};
  const users = await prisma.user.findMany({
    where,
    select: { ...SELECT, ...KS_INCLUDE },
    orderBy: { createdAt: 'asc' },
  });
  res.json(users);
};

exports.setKeywordSets = async (req, res) => {
  const { id } = req.params;
  const { keywordSetIds = [] } = req.body;
  await prisma.userKeywordSet.deleteMany({ where: { userId: id } });
  if (keywordSetIds.length) {
    await prisma.userKeywordSet.createMany({
      data: keywordSetIds.map((ksId) => ({ userId: id, keywordSetId: ksId })),
    });
  }
  const rows = await prisma.userKeywordSet.findMany({
    where: { userId: id },
    include: { keywordSet: { select: { id: true, name: true } } },
  });
  res.json(rows.map((r) => r.keywordSet));
};

exports.create = async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Nome, email e senha são obrigatórios.' });
  }
  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(400).json({ error: 'E-mail já cadastrado.' });

  const companyId = req.user.companyId;
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { name, email, passwordHash, role: role === 'ADMIN' ? 'ADMIN' : 'USER', companyId },
    select: SELECT,
  });
  res.status(201).json(user);
};

exports.update = async (req, res) => {
  const { id } = req.params;
  const { name, email, role, password, active } = req.body;

  const current = await prisma.user.findUnique({ where: { id } });
  if (!current) return res.status(404).json({ error: 'Usuário não encontrado.' });
  if (req.user.role === 'ADMIN' && current.companyId !== req.user.companyId) {
    return res.status(403).json({ error: 'Sem permissão.' });
  }

  const data = {};
  if (name) data.name = name;
  if (role && ['USER', 'ADMIN'].includes(role)) data.role = role;
  if (password) data.passwordHash = await bcrypt.hash(password, 10);

  if (active === false && current.active !== false) {
    data.active = false;
    data.email = current.email.replace('@', '#');
  } else if (active === true && !current.active) {
    if (!email) return res.status(400).json({ error: 'Informe o novo e-mail para reativar o usuário.' });
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) return res.status(400).json({ error: 'E-mail já cadastrado.' });
    data.active = true;
    data.email = email;
  } else if (email && active !== false) {
    if (email !== current.email) {
      const exists = await prisma.user.findUnique({ where: { email } });
      if (exists) return res.status(400).json({ error: 'E-mail já cadastrado.' });
    }
    data.email = email;
  }

  const user = await prisma.user.update({ where: { id }, data, select: SELECT });
  res.json(user);
};

exports.remove = async (req, res) => {
  const { id } = req.params;
  if (id === req.user.id) return res.status(400).json({ error: 'Não é possível remover sua própria conta.' });
  await prisma.user.delete({ where: { id } });
  res.status(204).send();
};
