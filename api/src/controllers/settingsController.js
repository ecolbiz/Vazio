const config = require('../config');
const prisma = require('../utils/prisma');
const { encrypt } = require('../utils/crypto');
const { getPlatformKeys } = require('../utils/companyConfig');

exports.getSettings = async (req, res) => {
  const platformKeys = await getPlatformKeys();
  const base = {
    provider: config.transcriptionProvider,
    openaiKeySet: !!platformKeys.openaiKey,
    groqKeySet: !!platformKeys.groqKey,
  };

  if (req.user.role === 'ADMIN' && req.user.companyId) {
    const company = await prisma.company.findUnique({
      where: { id: req.user.companyId },
      select: { providerMode: true, transcriptionProvider: true, groqKey: true, openaiKey: true, allowedProviders: true },
    });
    if (company) {
      base.companyMode = company.providerMode || 'platform';
      base.companyProvider = company.transcriptionProvider || null;
      base.companyGroqKeySet = !!company.groqKey;
      base.companyOpenaiKeySet = !!company.openaiKey;
      base.allowedProviders = Array.isArray(company.allowedProviders) ? company.allowedProviders : ['groq', 'openai'];
    }
  }

  res.json(base);
};

exports.updateProvider = (req, res) => {
  if (req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Apenas o super-administrador pode alterar o provedor global.' });
  }
  const { provider } = req.body;
  if (!['openai', 'groq'].includes(provider)) {
    return res.status(400).json({ error: 'Provedor inválido.' });
  }
  config.transcriptionProvider = provider;
  res.json({ provider: config.transcriptionProvider });
};

exports.updateCompanyConfig = async (req, res) => {
  if (req.user.role !== 'ADMIN' || !req.user.companyId) {
    return res.status(403).json({ error: 'Apenas administradores de empresa podem alterar esta configuração.' });
  }

  const { providerMode, transcriptionProvider, groqKey, openaiKey } = req.body;
  const data = {};

  if (providerMode !== undefined) {
    if (!['platform', 'own'].includes(providerMode)) {
      return res.status(400).json({ error: 'providerMode deve ser "platform" ou "own".' });
    }
    data.providerMode = providerMode;
  }

  if (transcriptionProvider !== undefined) {
    if (transcriptionProvider !== null && !['groq', 'openai'].includes(transcriptionProvider)) {
      return res.status(400).json({ error: 'transcriptionProvider deve ser "groq" ou "openai".' });
    }
    data.transcriptionProvider = transcriptionProvider;
  }

  if (groqKey !== undefined) {
    try { data.groqKey = groqKey ? encrypt(groqKey) : null; }
    catch (e) { return res.status(500).json({ error: e.message }); }
  }
  if (openaiKey !== undefined) {
    try { data.openaiKey = openaiKey ? encrypt(openaiKey) : null; }
    catch (e) { return res.status(500).json({ error: e.message }); }
  }

  const company = await prisma.company.update({
    where: { id: req.user.companyId },
    data,
    select: { providerMode: true, transcriptionProvider: true, groqKey: true, openaiKey: true },
  });

  res.json({
    companyMode: company.providerMode,
    companyProvider: company.transcriptionProvider,
    companyGroqKeySet: !!company.groqKey,
    companyOpenaiKeySet: !!company.openaiKey,
  });
};

exports.getOpenAICredits = async (req, res) => {
  if (!config.openaiKey) {
    return res.status(400).json({ error: 'OPENAI_API_KEY não configurada.' });
  }
  try {
    const response = await fetch('https://api.openai.com/v1/dashboard/billing/credit_grants', {
      headers: { Authorization: `Bearer ${config.openaiKey}` },
    });
    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({ error: data.error?.message || 'Erro ao consultar créditos.' });
    }
    res.json({
      total_granted: data.total_granted,
      total_used: data.total_used,
      total_available: data.total_available,
    });
  } catch {
    res.status(502).json({ error: 'Não foi possível conectar à API da OpenAI.' });
  }
};
