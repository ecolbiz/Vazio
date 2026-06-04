const fs = require('fs');
const OpenAI = require('openai');
const Groq = require('groq-sdk');
const { getEffectiveConfig } = require('../utils/companyConfig');

async function transcribeAudio(filePath, companyId) {
  const cfg = await getEffectiveConfig(companyId);
  const buffer = fs.readFileSync(filePath);
  const file = await OpenAI.toFile(buffer, 'audio.m4a', { type: 'audio/m4a' });

  if (cfg.provider === 'openai') {
    const client = new OpenAI({ apiKey: cfg.openaiKey });
    return client.audio.transcriptions.create({
      file, model: 'whisper-1', language: 'pt', response_format: 'text',
    });
  }

  const client = new Groq({ apiKey: cfg.groqKey });
  return client.audio.transcriptions.create({
    file, model: 'whisper-large-v3-turbo', language: 'pt', response_format: 'text',
  });
}

function parseStructuredText(transcript) {
  const get = (label) => {
    const regex = new RegExp(`${label}:\\s*([\\s\\S]*?)(?=\\n(?:DATA|CLIENTE|MEIO|ASSUNTO):|$)`, 'i');
    const match = transcript.match(regex);
    return match ? match[1].trim() : null;
  };
  return {
    extractedDate: get('DATA'),
    extractedClient: get('CLIENTE'),
    extractedMedium: get('MEIO'),
    extractedSubject: get('ASSUNTO'),
  };
}

module.exports = { transcribeAudio, parseStructuredText };
