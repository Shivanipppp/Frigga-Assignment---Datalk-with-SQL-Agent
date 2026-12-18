import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import type {
  CustomDatasetRecord,
  QueryHistoryItem,
  SavedQueryItem,
  SuggestedChart,
} from '../../src/types/datalk.ts';

interface LocalStoreSchema {
  history: QueryHistoryItem[];
  savedQueries: SavedQueryItem[];
  customDatasets: CustomDatasetRecord[];
}

const SUGGESTED_CHART_SUBSCHEMA = new mongoose.Schema<SuggestedChart>(
  {
    type: { type: String, enum: ['bar', 'line', 'metric', 'table'], required: true },
    xKey: { type: String, required: false },
    yKey: { type: String, required: false },
    title: { type: String, required: false },
  },
  { _id: false },
);

const QueryHistorySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    prompt: { type: String, default: '' },
    sql: { type: String, required: true },
    explanation: { type: String, default: '' },
    rowCount: { type: Number, default: 0 },
    executionTimeMs: { type: Number, default: 0 },
    status: { type: String, enum: ['success', 'error'], required: true },
    errorMessage: { type: String, required: false },
    suggestedChart: { type: SUGGESTED_CHART_SUBSCHEMA, required: false },
    createdAt: { type: String, required: true },
  },
  { collection: 'query_histories' },
);

const SavedQuerySchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    prompt: { type: String, default: '' },
    sql: { type: String, required: true },
    suggestedChart: { type: SUGGESTED_CHART_SUBSCHEMA, required: false },
    createdAt: { type: String, required: true },
    updatedAt: { type: String, required: true },
  },
  { collection: 'saved_queries' },
);

const CustomDatasetSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    tableName: { type: String, required: true, unique: true },
    description: { type: String, default: '' },
    columns: [
      {
        name: { type: String, required: true },
        type: { type: String, enum: ['TEXT', 'INTEGER', 'REAL'], required: true },
      },
    ],
    rows: { type: [mongoose.Schema.Types.Mixed], default: [] },
    createdAt: { type: String, required: true },
  },
  { collection: 'custom_datasets' },
);

const QueryHistoryModel =
  mongoose.models.QueryHistory || mongoose.model('QueryHistory', QueryHistorySchema);
const SavedQueryModel =
  mongoose.models.SavedQuery || mongoose.model('SavedQuery', SavedQuerySchema);
const CustomDatasetModel =
  mongoose.models.CustomDataset || mongoose.model('CustomDataset', CustomDatasetSchema);

const DEFAULT_SAVED_QUERIES: SavedQueryItem[] = [
  {
    id: 'starter-revenue-by-industry',
    title: 'Completed Order Revenue by Industry',
    description: 'Aggregates completed order revenue, average order size, and active customer count across industries.',
    prompt: 'Which industries generate the highest revenue from completed orders?',
    sql: `SELECT
  c.industry,
  COUNT(DISTINCT c.id) AS customer_count,
  COUNT(o.id) AS completed_orders,
  ROUND(SUM(o.amount * (1 - o.discount_pct / 100.0)), 2) AS net_revenue
FROM customers c
JOIN orders o ON o.customer_id = c.id
WHERE o.order_status = 'completed'
GROUP BY c.industry
ORDER BY net_revenue DESC;`,
    suggestedChart: {
      type: 'bar',
      xKey: 'industry',
      yKey: 'net_revenue',
      title: 'Net Completed Order Revenue by Industry',
    },
    createdAt: '2026-12-16T09:00:00.000Z',
    updatedAt: '2026-12-16T09:00:00.000Z',
  },
  {
    id: 'starter-monthly-revenue-trend',
    title: 'Monthly Order Revenue Trend (2026)',
    description: 'Tracks monthly completed order volume and net revenue over 2026.',
    prompt: 'Show the monthly revenue trend from completed orders in 2026.',
    sql: `SELECT
  substr(ordered_at, 1, 7) AS month,
  COUNT(*) AS order_count,
  ROUND(SUM(amount * (1 - discount_pct / 100.0)), 2) AS net_revenue
FROM orders
WHERE order_status = 'completed'
GROUP BY substr(ordered_at, 1, 7)
ORDER BY month ASC;`,
    suggestedChart: {
      type: 'line',
      xKey: 'month',
      yKey: 'net_revenue',
      title: 'Monthly Completed Revenue (2026)',
    },
    createdAt: '2026-12-16T09:05:00.000Z',
    updatedAt: '2026-12-16T09:05:00.000Z',
  },
  {
    id: 'starter-tier-support-health',
    title: 'Plan Tier Support & CSAT Health',
    description: 'Compares MRR, average ticket resolution time, and CSAT score across subscription tiers.',
    prompt: 'Compare average resolution hours and CSAT score by customer plan tier.',
    sql: `SELECT
  c.plan_tier,
  COUNT(DISTINCT c.id) AS accounts,
  ROUND(AVG(c.mrr), 0) AS avg_mrr,
  COUNT(t.id) AS ticket_count,
  ROUND(AVG(t.resolution_hours), 1) AS avg_resolution_hrs,
  ROUND(AVG(t.csat_score), 2) AS avg_csat
FROM customers c
LEFT JOIN support_tickets t ON t.customer_id = c.id
GROUP BY c.plan_tier
ORDER BY avg_mrr DESC;`,
    suggestedChart: {
      type: 'bar',
      xKey: 'plan_tier',
      yKey: 'avg_resolution_hrs',
      title: 'Average Ticket Resolution Hours by Plan Tier',
    },
    createdAt: '2026-12-16T09:10:00.000Z',
    updatedAt: '2026-12-16T09:10:00.000Z',
  },
];

let storageMode: 'mongodb' | 'local-file' = 'local-file';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');

function ensureLocalStore(): LocalStoreSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: LocalStoreSchema = {
      history: [],
      savedQueries: DEFAULT_SAVED_QUERIES,
      customDatasets: [],
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalStoreSchema>;
    return {
      history: Array.isArray(parsed.history) ? parsed.history : [],
      savedQueries: Array.isArray(parsed.savedQueries) ? parsed.savedQueries : DEFAULT_SAVED_QUERIES,
      customDatasets: Array.isArray(parsed.customDatasets) ? parsed.customDatasets : [],
    };
  } catch {
    return {
      history: [],
      savedQueries: DEFAULT_SAVED_QUERIES,
      customDatasets: [],
    };
  }
}

function writeLocalStore(store: LocalStoreSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

export async function initPersistence(): Promise<'mongodb' | 'local-file'> {
  const uri = process.env.MONGODB_URI?.trim();
  if (uri) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      storageMode = 'mongodb';
      console.log('Connected to MongoDB via Mongoose.');

      const existingCount = await SavedQueryModel.countDocuments();
      if (existingCount === 0) {
        await SavedQueryModel.insertMany(DEFAULT_SAVED_QUERIES);
      }
      return storageMode;
    } catch (err) {
      console.warn('MongoDB connection failed; falling back to local JSON store:', (err as Error).message);
    }
  }

  storageMode = 'local-file';
  ensureLocalStore();
  return storageMode;
}

export function getStorageMode(): 'mongodb' | 'local-file' {
  return storageMode;
}

export async function listHistory(limit = 50): Promise<QueryHistoryItem[]> {
  if (storageMode === 'mongodb') {
    const docs = await QueryHistoryModel.find({}, { _id: 0, __v: 0 })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return docs as unknown as QueryHistoryItem[];
  }
  const store = ensureLocalStore();
  return store.history.slice(0, limit);
}

export async function addHistory(
  entry: Omit<QueryHistoryItem, 'id' | 'createdAt'>,
): Promise<QueryHistoryItem> {
  const item: QueryHistoryItem = {
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };

  if (storageMode === 'mongodb') {
    await QueryHistoryModel.create(item);
    return item;
  }

  const store = ensureLocalStore();
  store.history = [item, ...store.history].slice(0, 100);
  writeLocalStore(store);
  return item;
}

export async function clearHistory(): Promise<void> {
  if (storageMode === 'mongodb') {
    await QueryHistoryModel.deleteMany({});
    return;
  }
  const store = ensureLocalStore();
  store.history = [];
  writeLocalStore(store);
}

export async function listSavedQueries(): Promise<SavedQueryItem[]> {
  if (storageMode === 'mongodb') {
    const docs = await SavedQueryModel.find({}, { _id: 0, __v: 0 })
      .sort({ updatedAt: -1 })
      .lean();
    return docs as unknown as SavedQueryItem[];
  }
  const store = ensureLocalStore();
  return [...store.savedQueries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createSavedQuery(input: {
  title: string;
  description?: string;
  prompt?: string;
  sql: string;
  suggestedChart?: SuggestedChart;
}): Promise<SavedQueryItem> {
  const now = new Date().toISOString();
  const item: SavedQueryItem = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    description: (input.description || '').trim(),
    prompt: (input.prompt || '').trim(),
    sql: input.sql.trim(),
    suggestedChart: input.suggestedChart,
    createdAt: now,
    updatedAt: now,
  };

  if (storageMode === 'mongodb') {
    await SavedQueryModel.create(item);
    return item;
  }

  const store = ensureLocalStore();
  store.savedQueries = [item, ...store.savedQueries];
  writeLocalStore(store);
  return item;
}

export async function updateSavedQuery(
  id: string,
  updates: Partial<Pick<SavedQueryItem, 'title' | 'description' | 'sql' | 'prompt' | 'suggestedChart'>>,
): Promise<SavedQueryItem | null> {
  const now = new Date().toISOString();
  if (storageMode === 'mongodb') {
    const doc = await SavedQueryModel.findOneAndUpdate(
      { id },
      { ...updates, updatedAt: now },
      { new: true, projection: { _id: 0, __v: 0 } },
    ).lean();
    return (doc as unknown as SavedQueryItem) || null;
  }

  const store = ensureLocalStore();
  const idx = store.savedQueries.findIndex((q) => q.id === id);
  if (idx === -1) return null;
  const updated: SavedQueryItem = {
    ...store.savedQueries[idx],
    ...updates,
    updatedAt: now,
  };
  store.savedQueries[idx] = updated;
  writeLocalStore(store);
  return updated;
}

export async function deleteSavedQuery(id: string): Promise<boolean> {
  if (storageMode === 'mongodb') {
    const res = await SavedQueryModel.deleteOne({ id });
    return res.deletedCount > 0;
  }
  const store = ensureLocalStore();
  const prevLen = store.savedQueries.length;
  store.savedQueries = store.savedQueries.filter((q) => q.id !== id);
  writeLocalStore(store);
  return store.savedQueries.length < prevLen;
}

export async function listCustomDatasets(): Promise<CustomDatasetRecord[]> {
  if (storageMode === 'mongodb') {
    const docs = await CustomDatasetModel.find({}, { _id: 0, __v: 0 }).lean();
    return docs as unknown as CustomDatasetRecord[];
  }
  const store = ensureLocalStore();
  return store.customDatasets;
}

export async function saveCustomDataset(
  input: Omit<CustomDatasetRecord, 'id' | 'createdAt'>,
): Promise<CustomDatasetRecord> {
  const item: CustomDatasetRecord = {
    ...input,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };

  if (storageMode === 'mongodb') {
    await CustomDatasetModel.findOneAndUpdate({ tableName: item.tableName }, item, {
      upsert: true,
      new: true,
    });
    return item;
  }

  const store = ensureLocalStore();
  store.customDatasets = [
    item,
    ...store.customDatasets.filter((d) => d.tableName !== item.tableName),
  ];
  writeLocalStore(store);
  return item;
}

export async function deleteCustomDataset(tableName: string): Promise<boolean> {
  if (storageMode === 'mongodb') {
    const res = await CustomDatasetModel.deleteOne({ tableName });
    return res.deletedCount > 0;
  }
  const store = ensureLocalStore();
  const prevLen = store.customDatasets.length;
  store.customDatasets = store.customDatasets.filter((d) => d.tableName !== tableName);
  writeLocalStore(store);
  return store.customDatasets.length < prevLen;
}
