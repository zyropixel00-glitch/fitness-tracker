const fs = require('fs');
const path = require('path');
const db = require('./db');

if (fs.existsSync(path.join(__dirname, '.env'))) {
  process.loadEnvFile(path.join(__dirname, '.env'));
}

const DATA_FILE = path.join(__dirname, 'data', 'records.json');

async function main() {
  if (!db.useSupabase()) {
    console.log('Atur dulu SUPABASE_URL dan SUPABASE_KEY (lihat .env.example).');
    process.exit(1);
  }
  if (!fs.existsSync(DATA_FILE)) {
    console.log('Tidak ada data lokal untuk dimigrasi.');
    return;
  }
  const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));

  const meta = { targetSteps: data.targetSteps || 10000, targetCalories: data.targetCalories || 2000 };
  await db.saveMeta(meta);
  console.log('Meta target tersimpan: ' + meta.targetSteps + ' langkah / ' + meta.targetCalories + ' kkal');

  const dates = Object.keys(data.days || {}).sort();
  for (const date of dates) {
    await db.upsertDay(date, data.days[date]);
    console.log('Migrasi ' + date + ': ' + data.days[date].steps + ' langkah, ' + data.days[date].calories + ' kkal');
  }
  console.log('Selesai! ' + dates.length + ' hari dimigrasi ke Supabase.');
}

main().catch(e => {
  console.error('Gagal migrasi:', e.message);
  process.exit(1);
});
