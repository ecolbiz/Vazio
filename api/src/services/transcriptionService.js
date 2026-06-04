const fs = require('fs');
const OpenAI = require('openai');
const Groq = require('groq-sdk');
const { getEffectiveConfig } = require('../utils/companyConfig');

async function getDuration(filePath) {
  try {
    const mm = await import('music-metadata');
    const meta = await mm.parseFile(filePath);
    return meta.format.duration ?? null;
  } catch {
    return null;
  }
}

async function transcribeAudio(filePath, companyId) {
  const cfg = await getEffectiveConfig(companyId);
  const [buffer, durationSeconds] = await Promise.all([
    Promise.resolve(fs.readFileSync(filePath)),
    getDuration(filePath),
  ]);
  const file = await OpenAI.toFile(buffer, 'audio.m4a', { type: 'audio/m4a' });

  if (cfg.provider === 'openai') {
    const client = new OpenAI({ apiKey: cfg.openaiKey });
    const text = await client.audio.transcriptions.create({
      file, model: 'whisper-1', language: 'pt', response_format: 'text',
    });
    return { text, durationSeconds, provider: 'openai' };
  }

  const client = new Groq({ apiKey: cfg.groqKey });
  const text = await client.audio.transcriptions.create({
    file, model: 'whisper-large-v3-turbo', language: 'pt', response_format: 'text',
  });
  return { text, durationSeconds, provider: 'groq' };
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
