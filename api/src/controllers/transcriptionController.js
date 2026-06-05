const prisma = require('../utils/prisma');
const { normalizeFields } = require('../services/normalizationService');
const { dispatch: webhookDispatch } = require('../services/webhookService');

const INCLUDE = {
  keywordSet: true,
  auditedBy: { select: { name: true } },
};

function parseWithKeywords(text, keywordDefs) {
  const result = {};
  const upper = text.toUpperCase();
  const NON_PARSEABLE = new Set(['Dropdown', 'StartTime', 'EndTime', 'ElapsedTime']);
  const parseable = keywordDefs.filter((k) => !NON_PARSEABLE.has(k.type));
  const names = parseable.map((k) => k.name);
  for (const kw of names) {
    const start = upper.indexOf(kw);
    if (start === -1) continue;
    let end = text.length;
    for (const other of names) {
      if (other === kw) continue;
      const pos = upper.indexOf(other, start + kw.length);
      if (pos !== -1 && pos < end) end = pos;
    }
    result[kw] = text.slice(start + kw.length, end).trim();
  }
  return result;
}

exports.get = async (req, res) => {
  const { id } = req.params;
  const audio = await prisma.audio.findUnique({
    where: { id },
    include: { transcription: { include: INCLUDE } },
  });
  if (!audio || audio.userId !== req.user.id) {
    return res.status(404).json({ error: 'Áudio não encontrado.' });
  }
  const result = audio.transcription
    ? { ...audio.transcription, sessionStartedAt: audio.sessionStartedAt, sessionEndedAt: audio.sessionEndedAt }
    : null;
  res.json(result);
};

exports.apply = async (req, res) => {
  const { id } = req.params;
  const { keywordSetId } = req.body;

  const audio = await prisma.audio.findUnique({
    where: { id },
    include: { transcription: true },
  });
  if (!audio || audio.userId !== req.user.id) {
    return res.status(404).json({ error: 'Áudio não encontrado.' });
  }

  if (audio.transcription?.auditedAt) {
    return res.status(400).json({ error: 'Transcrição já auditada.' });
  }

  const fullText = audio.transcription?.fullText || audio.transcriptRaw || '';
  let fields = {};

  if (keywordSetId) {
    const ks = await prisma.keywordSet.findUnique({ where: { id: keywordSetId } });
    if (ks) fields = parseWithKeywords(fullText, ks.keywords);
  }

  const transcription = await prisma.transcription.upsert({
    where: { audioId: id },
    create: { audioId: id, fullText, fields, keywordSetId: keywordSetId || null },
    update: { fields, keywordSetId: keywordSetId || null },
    include: INCLUDE,
  });

  res.json(transcription);
};

exports.audit = async (req, res) => {
  const { id } = req.params;
  const audio = await prisma.audio.findUnique({ where: { id } });
  if (!audio || audio.userId !== req.user.id) {
    return res.status(404).json({ error: 'Áudio não encontrado.' });
  }
  const transcription = await prisma.transcription.update({
    where: { audioId: id },
    data: { auditedAt: new Date(), auditedByUserId: req.user.id },
    include: INCLUDE,
  });
  res.json(transcription);
};

exports.unaudit = async (req, res) => {
  const { id } = req.params;
  const audio = await prisma.audio.findUnique({ where: { id } });
  if (!audio || audio.userId !== req.user.id) {
    return res.status(404).json({ error: 'Áudio não encontrado.' });
  }
  const transcription = await prisma.transcription.update({
    where: { audioId: id },
    data: { auditedAt: null, auditedByUserId: null },
    include: INCLUDE,
  });
  res.json(transcription);
};

function fmtHHMM(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function minsToHHMM(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function ceilElapsedMins(startISO, endISO) {
  if (!startISO || !endISO) return null;
  const diff = (new Date(endISO) - new Date(startISO)) / 1000;
  return Math.max(1, Math.ceil(diff / 60));
}

function elapsedFromHHMM(startHHMM, endHHMM) {
  if (!startHHMM || !endHHMM) return null;
  const [sh, sm] = startHHMM.split(':').map(Number);
  const [eh, em] = endHHMM.split(':').map(Number);
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return null;
  let diff = (eh * 60 + em) - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60;
  return Math.max(1, diff);
}

exports.normalize = async (req, res) => {
  const { id } = req.params;
  const audio = await prisma.audio.findUnique({
    where: { id },
    include: { transcription: { include: { keywordSet: true } } },
  });
  if (!audio || audio.userId !== req.user.id) {
    return res.status(404).json({ error: 'Áudio não encontrado.' });
  }
  const t = audio.transcription;
  if (!t) return res.status(400).json({ error: 'Sem transcrição.' });
  if (t.auditedAt) return res.status(400).json({ error: 'Transcrição já auditada.' });

  const keywords =
    t.keywordSet?.keywords ||
    Object.keys(t.fields || {}).map((k) => ({ name: k, type: 'String' }));

  const prefilled = { ...(t.fields || {}) };
  for (const kw of keywords) {
    if (kw.type === 'StartTime' && audio.sessionStartedAt) prefilled[kw.name] = fmtHHMM(audio.sessionStartedAt);
    if (kw.type === 'EndTime' && audio.sessionEndedAt) prefilled[kw.name] = fmtHHMM(audio.sessionEndedAt);
  }

  // Compute ElapsedTime with ceiling: prefer raw session timestamps (second precision), fallback to HH:MM fields
  const elapsedKws = keywords.filter((kw) => kw.type === 'ElapsedTime');
  if (elapsedKws.length > 0) {
    const stKw = keywords.find((kw) => kw.type === 'StartTime');
    const etKw = keywords.find((kw) => kw.type === 'EndTime');
    const mins = (audio.sessionStartedAt && audio.sessionEndedAt)
      ? ceilElapsedMins(audio.sessionStartedAt, audio.sessionEndedAt)
      : (stKw && etKw ? elapsedFromHHMM(prefilled[stKw.name], prefilled[etKw.name]) : null);
    if (mins !== null) {
      for (const kw of elapsedKws) prefilled[kw.name] = minsToHHMM(mins);
    }
  }

  const { fields: normalized, tokens, provider } = await normalizeFields(t.fullText, prefilled, keywords, audio.companyId);

  const updated = await prisma.transcription.update({
    where: { audioId: id },
    data: { fields: normalized },
    include: INCLUDE,
  });

  if (audio.companyId && tokens) {
    prisma.tokenUsage.create({
      data: {
        companyId: audio.companyId,
        audioId: id,
        type: 'normalization',
        provider,
        promptTokens: tokens.prompt,
        completionTokens: tokens.completion,
        totalTokens: tokens.total,
      },
    }).catch(() => null);
  }

  res.json(updated);
};

exports.dispatch = async (req, res) => {
  const { id } = req.params;
  const audio = await prisma.audio.findUnique({
    where: { id },
    include: {
      user: { select: { name: true } },
      transcription: {
        include: {
          keywordSet: true,
          auditedBy: { select: { name: true } },
        },
      },
    },
  });
  if (!audio || audio.userId !== req.user.id) {
    return res.status(404).json({ error: 'Áudio não encontrado.' });
  }
  const t = audio.transcription;
  if (!t) return res.status(400).json({ error: 'Sem transcrição.' });

  const webhook = t.keywordSet?.webhook;
  if (!webhook?.url) return res.status(400).json({ error: 'Nenhum webhook configurado para este CPC.' });

  try {
    const result = await webhookDispatch(webhook, t, audio);
    res.json({ ok: result.ok, status: result.status, body: result.body });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
};

exports.update = async (req, res) => {
  const { id } = req.params;
  const { fields, keywordSetId } = req.body;

  const audio = await prisma.audio.findUnique({ where: { id } });
  if (!audio || audio.userId !== req.user.id) {
    return res.status(404).json({ error: 'Áudio não encontrado.' });
  }

  const transcription = await prisma.transcription.upsert({
    where: { audioId: id },
    create: {
      audioId: id,
      fullText: audio.transcriptRaw || '',
      fields: fields || {},
      keywordSetId: keywordSetId || null,
    },
    update: {
      ...(fields !== undefined && { fields }),
      ...(keywordSetId !== undefined && { keywordSetId: keywordSetId || null }),
    },
    include: INCLUDE,
  });

  res.json(transcription);
};
