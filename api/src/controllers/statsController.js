const prisma = require('../utils/prisma');

const PERIOD = {
  day:      { days: 1,   trunc: 'hour'  },
  week:     { days: 7,   trunc: 'day'   },
  month:    { days: 30,  trunc: 'day'   },
  quarter:  { days: 90,  trunc: 'week'  },
  semester: { days: 180, trunc: 'week'  },
  year:     { days: 365, trunc: 'month' },
};

function toNum(v) {
  return typeof v === 'bigint' ? Number(v) : (Number(v) || 0);
}

exports.getStats = async (req, res) => {
  const cfg = PERIOD[req.query.period] || PERIOD.month;
  const since = new Date(Date.now() - cfg.days * 24 * 60 * 60 * 1000);

  const byCompany = await prisma.$queryRaw`
    SELECT
      c.id                                                                          AS "companyId",
      c.name                                                                        AS "companyName",
      c.active,
      COUNT(DISTINCT a.id)::int                                                     AS audios,
      COUNT(DISTINCT CASE WHEN a.status = 'TRANSCRIBED' THEN a.id END)::int        AS transcribed,
      COUNT(DISTINCT CASE WHEN t."auditedAt" IS NOT NULL THEN a.id END)::int        AS audited,
      COUNT(DISTINCT CASE
        WHEN ks.webhook IS NOT NULL
          AND (ks.webhook::jsonb->>'url') IS NOT NULL
          AND (ks.webhook::jsonb->>'url') <> ''
        THEN a.id END)::int                                                         AS "withWebhook",
      COALESCE(SUM(a."fileSize"), 0)::bigint                                        AS "totalBytes",
      COALESCE(SUM(a."durationSeconds"), 0)                                         AS "totalDurationSeconds"
    FROM "Company" c
    LEFT JOIN "Audio" a ON a."companyId" = c.id AND a."createdAt" >= ${since}
    LEFT JOIN "Transcription" t ON t."audioId" = a.id
    LEFT JOIN "KeywordSet" ks ON ks.id = t."keywordSetId"
    GROUP BY c.id, c.name, c.active
    ORDER BY c.name
  `;

  const evolution = await prisma.$queryRawUnsafe(
    `SELECT
       date_trunc('${cfg.trunc}', a."createdAt") AS date,
       COUNT(a.id)::int                           AS audios,
       COUNT(CASE WHEN t."auditedAt" IS NOT NULL THEN 1 END)::int AS audited
     FROM "Audio" a
     LEFT JOIN "Transcription" t ON t."audioId" = a.id
     WHERE a."createdAt" >= $1
     GROUP BY date_trunc('${cfg.trunc}', a."createdAt")
     ORDER BY date`,
    since
  );

  const totals = byCompany.reduce(
    (acc, c) => ({
      companies:   acc.companies   + (c.active ? 1 : 0),
      audios:      acc.audios      + toNum(c.audios),
      transcribed: acc.transcribed + toNum(c.transcribed),
      audited:     acc.audited     + toNum(c.audited),
      withWebhook:          acc.withWebhook          + toNum(c.withWebhook),
      totalBytes:           acc.totalBytes           + toNum(c.totalBytes),
      totalDurationSeconds: acc.totalDurationSeconds + (Number(c.totalDurationSeconds) || 0),
    }),
    { companies: 0, audios: 0, transcribed: 0, audited: 0, withWebhook: 0, totalBytes: 0, totalDurationSeconds: 0 }
  );

  res.json({
    totals,
    byCompany: byCompany.map((c) => ({
      ...c,
      audios:      toNum(c.audios),
      transcribed: toNum(c.transcribed),
      audited:     toNum(c.audited),
      withWebhook: toNum(c.withWebhook),
      unaudited:            toNum(c.transcribed) - toNum(c.audited),
      totalBytes:           toNum(c.totalBytes),
      totalDurationSeconds: Number(c.totalDurationSeconds) || 0,
    })),
    evolution: evolution.map((e) => ({
      date:    e.date instanceof Date ? e.date.toISOString() : String(e.date),
      audios:  toNum(e.audios),
      audited: toNum(e.audited),
    })),
  });
};
