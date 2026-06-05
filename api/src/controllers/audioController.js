const fs = require('fs');
const prisma = require('../utils/prisma');
const { transcribeAudio, parseStructuredText } = require('../services/transcriptionService');

exports.uploadAudio = async (req, res) => {
  const fileSize = fs.existsSync(req.file.path) ? fs.statSync(req.file.path).size : null;
  const audio = await prisma.audio.create({
    data: { userId: req.user.id, companyId: req.user.companyId, filePath: req.file.path, fileSize }
  });

  prisma.auditLog.create({
    data: { actorUserId: req.user.id, audioId: audio.id, action: 'CREATE', newValue: { filePath: req.file.path } }
  }).catch(() => null);

  (async () => {
    try {
      const { text: transcriptRaw, durationSeconds, provider } = await transcribeAudio(req.file.path, req.user.companyId);
      const structured = parseStructuredText(transcriptRaw);
      await prisma.audio.update({ where: { id: audio.id }, data: { ...structured, transcriptRaw, status: 'TRANSCRIBED', durationSeconds } });
      await prisma.transcription.upsert({
        where: { audioId: audio.id },
        create: { audioId: audio.id, fullText: transcriptRaw, fields: {} },
        update: { fullText: transcriptRaw },
      });
      if (req.user.companyId && durationSeconds) {
        prisma.tokenUsage.create({
          data: {
            companyId: req.user.companyId,
            audioId: audio.id,
            type: 'transcription',
            provider,
            durationSeconds,
          },
        }).catch(() => null);
      }
    } catch (err) {
      console.error('[transcription error]', err?.message ?? err);
      await prisma.audio.update({ where: { id: audio.id }, data: { status: 'FAILED' } });
    }
  })();

  res.status(201).json(audio);
};

exports.listMine = async (req, res) => {
  const showHidden = req.query.showHidden === 'true';
  const audios = await prisma.audio.findMany({
    where: { userId: req.user.id, ...(showHidden ? {} : { hidden: false }) },
    orderBy: { createdAt: 'desc' },
    include: { transcription: { select: { auditedAt: true } } },
  });
  res.json(audios);
};

exports.deleteMine = async (req, res) => {
  const { id } = req.params;
  const audio = await prisma.audio.findUnique({
    where: { id },
    include: { transcription: { select: { auditedAt: true } } },
  });
  if (!audio || audio.userId !== req.user.id) return res.status(404).json({ error: 'Áudio não encontrado' });
  if (audio.transcription?.auditedAt) return res.status(400).json({ error: 'Áudio auditado não pode ser removido.' });

  await prisma.audio.delete({ where: { id } });
  res.status(204).send();
};

exports.hideMine = async (req, res) => {
  const { id } = req.params;
  const audio = await prisma.audio.findUnique({ where: { id } });
  if (!audio || audio.userId !== req.user.id) return res.status(404).json({ error: 'Áudio não encontrado' });
  await prisma.audio.update({ where: { id }, data: { hidden: true } });
  res.status(204).send();
};

exports.unhideMine = async (req, res) => {
  const { id } = req.params;
  const audio = await prisma.audio.findUnique({ where: { id } });
  if (!audio || audio.userId !== req.user.id) return res.status(404).json({ error: 'Áudio não encontrado' });
  await prisma.audio.update({ where: { id }, data: { hidden: false } });
  res.status(204).send();
};

exports.patchSession = async (req, res) => {
  const { id } = req.params;
  const { sessionStartedAt, sessionEndedAt } = req.body;
  const audio = await prisma.audio.findUnique({ where: { id } });
  if (!audio || audio.userId !== req.user.id) return res.status(404).json({ error: 'Áudio não encontrado' });
  const updated = await prisma.audio.update({
    where: { id },
    data: {
      sessionStartedAt: sessionStartedAt ? new Date(sessionStartedAt) : null,
      sessionEndedAt: sessionEndedAt ? new Date(sessionEndedAt) : null,
    },
  });
  res.json(updated);
};

exports.searchAll = async (req, res) => {
  const { q = '', audited } = req.query;
  const where = {};

  if (req.user.role !== 'SUPER_ADMIN') {
    where.companyId = req.user.companyId;
  }

  if (q) {
    where.OR = [
      { user: { name: { contains: q, mode: 'insensitive' } } },
      { transcription: { auditedBy: { name: { contains: q, mode: 'insensitive' } } } },
      { transcription: { keywordSet: { name: { contains: q, mode: 'insensitive' } } } },
    ];
  }

  if (audited === 'yes') where.transcription = { auditedAt: { not: null } };
  if (audited === 'no') where.transcription = { auditedAt: null };

  const audios = await prisma.audio.findMany({
    where,
    include: {
      user: { select: { name: true, email: true } },
      transcription: {
        include: {
          keywordSet: { select: { name: true, keywords: true } },
          auditedBy: { select: { name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(audios);
};

exports.updateStructured = async (req, res) => {
  const { id } = req.params;
  const patch = req.body;
  const old = await prisma.audio.findUnique({ where: { id } });
  if (!old) return res.status(404).json({ error: 'Áudio não encontrado' });

  const updated = await prisma.audio.update({ where: { id }, data: patch });
  await prisma.auditLog.create({ data: { actorUserId: req.user.id, audioId: id, action: 'UPDATE_STRUCTURED_FIELDS', oldValue: old, newValue: patch } });
  res.json(updated);
};
