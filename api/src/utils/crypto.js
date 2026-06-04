const crypto = require('crypto');

const ALGO = 'aes-256-gcm';

function getKey() {
  const hex = process.env.ENCRYPTION_KEY || '';
  if (hex.length !== 64) return null;
  return Buffer.from(hex, 'hex');
}

function encrypt(text) {
  if (!text) return null;
  const key = getKey();
  if (!key) throw new Error('ENCRYPTION_KEY não configurada. Defina uma string hex de 64 caracteres no .env.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decrypt(stored) {
  if (!stored) return null;
  const key = getKey();
  if (!key) { console.warn('[crypto] ENCRYPTION_KEY ausente — chave da empresa não pode ser descriptografada.'); return null; }
  try {
    const [ivHex, tagHex, encHex] = stored.split(':');
    const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]).toString('utf8');
  } catch {
    console.error('[crypto] Falha ao descriptografar chave da empresa.');
    return null;
  }
}

module.exports = { encrypt, decrypt };
