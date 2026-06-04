const prisma = require('./prisma');
const { decrypt } = require('./crypto');
const config = require('../config');

const PLATFORM = () => ({
  provider: config.transcriptionProvider,
  groqKey: config.groqKey,
  openaiKey: config.openaiKey,
});

async function getEffectiveConfig(companyId) {
  if (!companyId) return PLATFORM();
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { providerMode: true, transcriptionProvider: true, groqKey: true, openaiKey: true },
  });
  if (!company || company.providerMode !== 'own') return PLATFORM();
  return {
    provider: company.transcriptionProvider || config.transcriptionProvider,
    groqKey: company.groqKey ? (decrypt(company.groqKey) ?? config.groqKey) : config.groqKey,
    openaiKey: company.openaiKey ? (decrypt(company.openaiKey) ?? config.openaiKey) : config.openaiKey,
  };
}

module.exports = { getEffectiveConfig };
