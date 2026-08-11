const express = require('express');
const path = require('path');
const fs = require('fs');

if (fs.existsSync(path.join(__dirname, '.env'))) {
  process.loadEnvFile(path.join(__dirname, '.env'));
}

const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const DEFAULT_STEPS = 10000;
const DEFAULT_CALORIES = 2000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function todayKey() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
}

app.get('/api/status', async (req, res) => {
  try {
    const key = req.query.date || todayKey();
    const meta = await db.getMeta();
    const day = (await db.getDay(key)) || { steps: 0, calories: 0, foods: [] };
    const stepsRemaining = Math.max(0, meta.targetSteps - day.steps);
    const caloriesRemaining = Math.max(0, meta.targetCalories - day.calories);
    res.json({
      date: key,
      steps: day.steps,
      calories: day.calories,
      foods: day.foods,
      targetSteps: meta.targetSteps,
      targetCalories: meta.targetCalories,
      stepsRemaining,
      caloriesRemaining,
      stepsPercent: Math.min(100, Math.round((day.steps / meta.targetSteps) * 100)),
      caloriesPercent: Math.min(100, Math.round((day.calories / meta.targetCalories) * 100)),
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/steps', async (req, res) => {
  try {
    const amount = parseInt(req.body.amount, 10);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Jumlah langkah tidak valid' });
    }
    const key = req.body.date || todayKey();
    const day = (await db.getDay(key)) || { steps: 0, calories: 0, foods: [] };
    day.steps += amount;
    await db.upsertDay(key, day);
    res.json({ ok: true, steps: day.steps, date: key });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/calories', async (req, res) => {
  try {
    const amount = parseInt(req.body.amount, 10);
    const name = (req.body.name || '').toString().trim() || 'Makanan';
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Jumlah kalori tidak valid' });
    }
    const key = req.body.date || todayKey();
    const day = (await db.getDay(key)) || { steps: 0, calories: 0, foods: [] };
    day.calories += amount;
    day.foods.push({ name, calories: amount, time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) });
    await db.upsertDay(key, day);
    res.json({ ok: true, calories: day.calories, foods: day.foods, date: key });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/target', async (req, res) => {
  try {
    const meta = await db.getMeta();
    if (req.body.targetSteps !== undefined) {
      const t = parseInt(req.body.targetSteps, 10);
      if (Number.isFinite(t) && t > 0) meta.targetSteps = t;
    }
    if (req.body.targetCalories !== undefined) {
      const t = parseInt(req.body.targetCalories, 10);
      if (Number.isFinite(t) && t > 0) meta.targetCalories = t;
    }
    await db.saveMeta(meta);
    res.json({ ok: true, targetSteps: meta.targetSteps, targetCalories: meta.targetCalories });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 14;
    const meta = await db.getMeta();
    const days = await db.listDays(limit);
    const out = days.map(d => ({
      date: d.date,
      steps: d.steps,
      calories: d.calories,
      stepsPercent: meta.targetSteps > 0 ? Math.min(100, Math.round((d.steps / meta.targetSteps) * 100)) : 0,
    }));
    res.json({ targetSteps: meta.targetSteps, targetCalories: meta.targetCalories, days: out });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/mode', (req, res) => {
  res.json({ mode: db.useSupabase() ? 'supabase' : 'local', defaults: { targetSteps: DEFAULT_STEPS, targetCalories: DEFAULT_CALORIES } });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Fitness Tracker berjalan di port ${PORT}`);
  const mode = db.useSupabase() ? 'Supabase (online)' : 'File lokal';
  console.log('Mode penyimpanan: ' + mode);
});
