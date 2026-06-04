const prisma = require('../utils/prisma');

// ── Plans ──────────────────────────────────────────────────────────

exports.listPlans = async (req, res) => {
  const plans = await prisma.subscriptionPlan.findMany({ orderBy: { createdAt: 'asc' } });
  res.json(plans);
};

exports.createPlan = async (req, res) => {
  const { name, basePrice, transcriptionPricePerMin, normalizationPricePer1k } = req.body;
  if (!name) return res.status(400).json({ error: 'Nome obrigatório.' });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      name,
      basePrice: basePrice ?? 0,
      transcriptionPricePerMin: transcriptionPricePerMin ?? 0,
      normalizationPricePer1k: normalizationPricePer1k ?? 0,
    },
  });
  res.status(201).json(plan);
};

exports.updatePlan = async (req, res) => {
  const { id } = req.params;
  const { name, basePrice, transcriptionPricePerMin, normalizationPricePer1k, active } = req.body;
  const data = {};
  if (name !== undefined) data.name = name;
  if (basePrice !== undefined) data.basePrice = basePrice;
  if (transcriptionPricePerMin !== undefined) data.transcriptionPricePerMin = transcriptionPricePerMin;
  if (normalizationPricePer1k !== undefined) data.normalizationPricePer1k = normalizationPricePer1k;
  if (typeof active === 'boolean') data.active = active;
  const plan = await prisma.subscriptionPlan.update({ where: { id }, data });
  res.json(plan);
};

exports.deletePlan = async (req, res) => {
  const { id } = req.params;
  const inUse = await prisma.company.count({ where: { subscriptionPlanId: id } });
  if (inUse > 0) return res.status(400).json({ error: 'Plano em uso por empresa(s). Desassocie antes de excluir.' });
  await prisma.subscriptionPlan.delete({ where: { id } });
  res.status(204).send();
};

// ── Token usage ────────────────────────────────────────────────────

exports.getUsage = async (req, res) => {
  const { companyId, year, month } = req.query;
  const where = {};
  if (companyId) where.companyId = companyId;
  if (year && month) {
    const from = new Date(Number(year), Number(month) - 1, 1);
    const to   = new Date(Number(year), Number(month), 1);
    where.createdAt = { gte: from, lt: to };
  }

  const rows = await prisma.tokenUsage.findMany({
    where,
    include: { company: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
  });

  // Aggregate by company
  const byCompany = {};
  for (const r of rows) {
    if (!byCompany[r.companyId]) {
      byCompany[r.companyId] = {
        companyId: r.companyId,
        companyName: r.company.name,
        transcriptionSeconds: 0,
        normalizationTokens: 0,
        normalizationPromptTokens: 0,
        normalizationCompletionTokens: 0,
      };
    }
    const agg = byCompany[r.companyId];
    if (r.type === 'transcription') {
      agg.transcriptionSeconds += r.durationSeconds || 0;
    } else {
      agg.normalizationTokens         += r.totalTokens || 0;
      agg.normalizationPromptTokens   += r.promptTokens || 0;
      agg.normalizationCompletionTokens += r.completionTokens || 0;
    }
  }

  res.json({ rows, byCompany: Object.values(byCompany) });
};

// ── Billing periods ────────────────────────────────────────────────

exports.listPeriods = async (req, res) => {
  const { year, month } = req.query;
  const where = {};
  if (year)  where.year  = Number(year);
  if (month) where.month = Number(month);

  const periods = await prisma.billingPeriod.findMany({
    where,
    include: {
      company: { select: { name: true, subscriptionPlan: { select: { name: true, basePrice: true, transcriptionPricePerMin: true, normalizationPricePer1k: true } } } },
    },
    orderBy: [{ year: 'desc' }, { month: 'desc' }, { company: { name: 'asc' } }],
  });
  res.json(periods);
};

exports.generatePeriod = async (req, res) => {
  const { companyId, year, month } = req.body;
  if (!companyId || !year || !month) return res.status(400).json({ error: 'companyId, year e month obrigatórios.' });

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: { subscriptionPlan: true },
  });
  if (!company) return res.status(404).json({ error: 'Empresa não encontrada.' });

  const from = new Date(year, month - 1, 1);
  const to   = new Date(year, month, 1);

  const usageRows = await prisma.tokenUsage.findMany({
    where: { companyId, createdAt: { gte: from, lt: to } },
  });

  let transcSec = 0, normTokens = 0;
  for (const r of usageRows) {
    if (r.type === 'transcription') transcSec  += r.durationSeconds || 0;
    else                            normTokens += r.totalTokens || 0;
  }

  const plan = company.subscriptionPlan;
  const baseAmount  = plan ? Number(plan.basePrice) : 0;
  const transcMin   = transcSec / 60;
  const transcCharge = plan ? transcMin * Number(plan.transcriptionPricePerMin) : 0;
  const normCharge   = plan ? (normTokens / 1000) * Number(plan.normalizationPricePer1k) : 0;
  const usageAmount  = transcCharge + normCharge;
  const totalAmount  = baseAmount + usageAmount;

  const period = await prisma.billingPeriod.upsert({
    where: { companyId_year_month: { companyId, year: Number(year), month: Number(month) } },
    create: { companyId, year: Number(year), month: Number(month), baseAmount, usageAmount, totalAmount },
    update: { baseAmount, usageAmount, totalAmount },
    include: {
      company: { select: { name: true, subscriptionPlan: { select: { name: true } } } },
    },
  });

  res.json({ ...period, transcriptionMinutes: transcMin, normalizationTokens: normTokens });
};

exports.updatePeriod = async (req, res) => {
  const { id } = req.params;
  const { status, notes, paidAt } = req.body;
  const data = {};
  if (status !== undefined) data.status = status;
  if (notes  !== undefined) data.notes  = notes;
  if (status === 'paid' && !paidAt) data.paidAt = new Date();
  if (status === 'open')            data.paidAt = null;
  if (paidAt !== undefined)         data.paidAt = paidAt ? new Date(paidAt) : null;
  const period = await prisma.billingPeriod.update({
    where: { id },
    data,
    include: { company: { select: { name: true } } },
  });
  res.json(period);
};
