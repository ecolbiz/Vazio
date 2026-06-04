const prisma = require('./prisma');
const { decrypt } = require('./crypto');
const config = require('../config');

async function getPlatformKeys() {
  const rows = await prisma.platformProvider.findMany({
    select: { id: true, apiKey: true },
  });
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  return {
    groqKey:   byId.groq?.apiKey   ? (decrypt(byId.groq.apiKey)   ?? config.groqKey)   : config.groqKey,
    openaiKey: byId.openai?.apiKey ? (decrypt(byId.openai.apiKey) ?? config.openaiKey) : config.openaiKey,
  };
}

async function getEffectiveConfig(companyId) {
  const platformKeys = await getPlatformKeys();

  if (!companyId) {
    return { provider: config.transcriptionProvider, ...platformKeys };
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { providerMode: true, transcriptionProvider: true, groqKey: true, openaiKey: true },
  });

  if (!company || company.providerMode !== 'own') {
    return { provider: config.transcriptionProvider, ...platformKeys };
  }

  return {
    provider:  company.transcriptionProvider || config.transcriptionProvider,
    groqKey:   company.groqKey   ? (decrypt(company.groqKey)   ?? platformKeys.groqKey)   : platformKeys.groqKey,
    openaiKey: company.openaiKey ? (decrypt(company.openaiKey) ?? platformKeys.openaiKey) : platformKeys.openaiKey,
  };
}

module.exports = { getEffectiveConfig, getPlatformKeys };
