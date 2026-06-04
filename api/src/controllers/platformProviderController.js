const prisma = require('../utils/prisma');
const { encrypt } = require('../utils/crypto');

function sanitize(p) {
  const { apiKey, ...rest } = p;
  return { ...rest, apiKeySet: !!apiKey };
}

exports.list = async (req, res) => {
  const providers = await prisma.platformProvider.findMany({ orderBy: { id: 'asc' } });
  res.json(providers.map(sanitize));
};

exports.create = async (req, res) => {
  const { id, name, enabled, transcriptionCostPerMin, normalizationCostPer1k, apiKey } = req.body;
  if (!id || !name) return res.status(400).json({ error: 'id e name são obrigatórios.' });
  const exists = await prisma.platformProvider.findUnique({ where: { id } });
  if (exists) return res.status(400).json({ error: 'Provedor com este ID já existe.' });
  const data = {
    id,
    name,
    enabled: enabled ?? true,
    transcriptionCostPerMin: transcriptionCostPerMin ?? 0,
    normalizationCostPer1k: normalizationCostPer1k ?? 0,
  };
  if (apiKey) {
    try { data.apiKey = encrypt(apiKey); }
    catch (e) { return res.status(500).json({ error: e.message }); }
  }
  const provider = await prisma.platformProvider.create({ data });
  res.status(201).json(sanitize(provider));
};

exports.update = async (req, res) => {
  const { id } = req.params;
  const { name, enabled, transcriptionCostPerMin, normalizationCostPer1k, apiKey } = req.body;
  const data = {};
  if (name !== undefined) data.name = name;
  if (typeof enabled === 'boolean') data.enabled = enabled;
  if (transcriptionCostPerMin !== undefined) data.transcriptionCostPerMin = transcriptionCostPerMin;
  if (normalizationCostPer1k !== undefined) data.normalizationCostPer1k = normalizationCostPer1k;
  if (apiKey !== undefined) {
    if (apiKey === null || apiKey === '') {
      data.apiKey = null;
    } else {
      try { data.apiKey = encrypt(apiKey); }
      catch (e) { return res.status(500).json({ error: e.message }); }
    }
  }
  const provider = await prisma.platformProvider.update({ where: { id }, data });
  res.json(sanitize(provider));
};

exports.remove = async (req, res) => {
  const { id } = req.params;
  await prisma.platformProvider.delete({ where: { id } });
  res.status(204).send();
};
