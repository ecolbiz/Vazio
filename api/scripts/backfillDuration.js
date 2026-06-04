const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const prisma = require('../src/utils/prisma');

async function run() {
  const audios = await prisma.audio.findMany({ where: { durationSeconds: null } });
  console.log(`Encontrados ${audios.length} áudios sem duração.`);
  const mm = await import('music-metadata');
  let updated = 0, skipped = 0;
  for (const audio of audios) {
    try {
      const meta = await mm.parseFile(audio.filePath);
      const dur = meta.format.duration;
      if (dur) {
        await prisma.audio.update({ where: { id: audio.id }, data: { durationSeconds: dur } });
        console.log(`  ✓ ${audio.id} — ${dur.toFixed(1)}s`);
        updated++;
      } else {
        skipped++;
      }
    } catch {
      console.log(`  ✗ ${audio.id} — arquivo não encontrado ou inválido`);
      skipped++;
    }
  }
  console.log(`\nConcluído: ${updated} atualizados, ${skipped} ignorados.`);
  await prisma.$disconnect();
}

run();
