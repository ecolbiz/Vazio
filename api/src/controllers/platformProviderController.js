const prisma = require('../utils/prisma');

exports.list = async (req, res) => {
  const providers = await prisma.platformProvider.findMany({ orderBy: { id: 'asc' } });
  res.json(providers);
};

exports.update = async (req, res) => {
  const { id } = req.params;
  const { enabled, transcriptionCostPerMin, normalizationCostPer1k } = req.body;
  const data = {};
  if (typeof enabled === 'boolean') data.enabled = enabled;
  if (transcriptionCostPerMin !== undefined) data.transcriptionCostPerMin = transcriptionCostPerMin;
  if (normalizationCostPer1k !== undefined) data.normalizationCostPer1k = normalizationCostPer1k;
  const provider = await prisma.platformProvider.update({ where: { id }, data });
  res.json(provider);
};
