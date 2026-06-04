const bcrypt = require('bcryptjs');
const prisma = require('../utils/prisma');
const { encrypt } = require('../utils/crypto');

exports.list = async (req, res) => {
  const companies = await prisma.company.findMany({
    include: {
      _count: { select: { users: true, audios: true, keywordSets: true } },
      subscriptionPlan: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
  res.json(companies);
};

exports.create = async (req, res) => {
  const { name, adminName, adminEmail, adminPassword } = req.body;
  if (!name || !adminName || !adminEmail || !adminPassword) {
    return res.status(400).json({ error: 'Preencha todos os campos.' });
  }
  const exists = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (exists) return res.status(400).json({ error: 'E-mail já cadastrado.' });

  const company = await prisma.company.create({ data: { name } });
  const passwordHash = await bcrypt.hash(adminPassword, 10);
  const admin = await prisma.user.create({
    data: { name: adminName, email: adminEmail, passwordHash, role: 'ADMIN', companyId: company.id },
    select: { id: true, name: true, email: true, role: true },
  });
  res.status(201).json({ company, admin });
};

exports.update = async (req, res) => {
  const { id } = req.params;
  const { name, active, subscriptionPlanId, allowedProviders } = req.body;
  const data = {};
  if (name) data.name = name;
  if (typeof active === 'boolean') data.active = active;
  if (subscriptionPlanId !== undefined) data.subscriptionPlanId = subscriptionPlanId || null;
  if (Array.isArray(allowedProviders)) data.allowedProviders = allowedProviders;
  const company = await prisma.company.update({
    where: { id },
    data,
    include: {
      _count: { select: { users: true, audios: true, keywordSets: true } },
      subscriptionPlan: { select: { id: true, name: true } },
    },
  });
  res.json(company);
};

exports.getUsers = async (req, res) => {
  const { id } = req.params;
  const users = await prisma.user.findMany({
    where: { companyId: id },
    select: { id: true, name: true, email: true, role: true, active: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });
  res.json(users);
};

exports.getConfig = async (req, res) => {
  const { id } = req.params;
  const company = await prisma.company.findUnique({
    where: { id },
    select: { id: true, name: true, providerMode: true, transcriptionProvider: true, groqKey: true, openaiKey: true },
  });
  if (!company) return res.status(404).json({ error: 'Empresa não encontrada.' });
  res.json({
    id: company.id,
    name: company.name,
    providerMode: company.providerMode || 'platform',
    transcriptionProvider: company.transcriptionProvider || null,
    groqKeySet: !!company.groqKey,
    openaiKeySet: !!company.openaiKey,
  });
};

exports.updateConfig = async (req, res) => {
  const { id } = req.params;
  const { providerMode, transcriptionProvider, groqKey, openaiKey } = req.body;
  const data = {};

  if (providerMode !== undefined) {
    if (!['platform', 'own'].includes(providerMode)) {
      return res.status(400).json({ error: 'providerMode inválido.' });
    }
    data.providerMode = providerMode;
  }
  if (transcriptionProvider !== undefined) data.transcriptionProvider = transcriptionProvider;
  if (groqKey !== undefined) {
    try { data.groqKey = groqKey ? encrypt(groqKey) : null; }
    catch (e) { return res.status(500).json({ error: e.message }); }
  }
  if (openaiKey !== undefined) {
    try { data.openaiKey = openaiKey ? encrypt(openaiKey) : null; }
    catch (e) { return res.status(500).json({ error: e.message }); }
  }

  const company = await prisma.company.update({
    where: { id },
    data,
    select: { id: true, name: true, providerMode: true, transcriptionProvider: true, groqKey: true, openaiKey: true },
  });

  res.json({
    id: company.id,
    name: company.name,
    providerMode: company.providerMode,
    transcriptionProvider: company.transcriptionProvider,
    groqKeySet: !!company.groqKey,
    openaiKeySet: !!company.openaiKey,
  });
};
