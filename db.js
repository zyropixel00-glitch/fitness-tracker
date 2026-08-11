const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'data', 'records.json');
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

const useSupabase = () => Boolean(SUPABASE_URL && SUPABASE_KEY);

function supabaseHeaders() {
  return {
    apikey: SUPABASE_KEY,
    Authorization: 'Bearer ' + SUPABASE_KEY,
    'Content-Type': 'application/json',
  };
}

async function supabaseRequest(table, options = {}) {
  const headers = { ...supabaseHeaders(), ...(options.headers || {}) };
  const res = await fetch(SUPABASE_URL + '/rest/v1/' + table, { ...options, headers });
  const text = await res.text();
  if (!res.ok) {
    throw new Error('Supabase ' + res.status + ': ' + text);
  }
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (e) {
    return text;
  }
}

function loadLocal() {
  if (!fs.existsSync(DATA_FILE)) {
    return { targetSteps: 10000, targetCalories: 2000, days: {} };
  }
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    return { targetSteps: 10000, targetCalories: 2000, days: {} };
  }
}

function saveLocal(data) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ---- SUPABASE ----

async function sbGetMeta() {
  const rows = await supabaseRequest('meta?select=*&id=eq.1&limit=1');
  if (rows && rows.length > 0) {
    return { targetSteps: rows[0].targetSteps, targetCalories: rows[0].targetCalories };
  }
  return { targetSteps: 10000, targetCalories: 2000 };
}

async function sbSaveMeta(meta) {
  await supabaseRequest('meta', {
    method: 'POST',
    headers: { ...supabaseHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ id: 1, targetSteps: meta.targetSteps, targetCalories: meta.targetCalories }),
  });
}

async function sbGetDay(date) {
  const rows = await supabaseRequest('days?select=*&date=eq.' + date + '&limit=1');
  if (rows && rows.length > 0) {
    return { steps: rows[0].steps, calories: rows[0].calories, foods: rows[0].foods || [] };
  }
  return null;
}

async function sbUpsertDay(date, day) {
  await supabaseRequest('days', {
    method: 'POST',
    headers: { ...supabaseHeaders(), Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ date, steps: day.steps, calories: day.calories, foods: day.foods }),
  });
}

async function sbListDays(limit) {
  const rows = await supabaseRequest('days?select=date,steps,calories&order=date.desc&limit=' + limit);
  return (rows || []).map(r => ({ date: r.date, steps: r.steps, calories: r.calories }));
}

// ---- PUBLIC API ----

async function getMeta() {
  if (useSupabase()) return sbGetMeta();
  const data = loadLocal();
  return { targetSteps: data.targetSteps, targetCalories: data.targetCalories };
}

async function saveMeta(meta) {
  if (useSupabase()) return sbSaveMeta(meta);
  const data = loadLocal();
  data.targetSteps = meta.targetSteps;
  data.targetCalories = meta.targetCalories;
  saveLocal(data);
}

async function getDay(date) {
  if (useSupabase()) return sbGetDay(date);
  const data = loadLocal();
  return data.days[date] ? { ...data.days[date] } : null;
}

async function upsertDay(date, day) {
  if (useSupabase()) return sbUpsertDay(date, day);
  const data = loadLocal();
  if (!data.days[date]) data.days[date] = { steps: 0, calories: 0, foods: [] };
  data.days[date].steps = day.steps;
  data.days[date].calories = day.calories;
  data.days[date].foods = day.foods;
  saveLocal(data);
}

async function listDays(limit) {
  if (useSupabase()) return sbListDays(limit);
  const data = loadLocal();
  return Object.entries(data.days)
    .map(([date, d]) => ({ date, steps: d.steps, calories: d.calories }))
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit);
}

module.exports = { getMeta, saveMeta, getDay, upsertDay, listDays, useSupabase };
