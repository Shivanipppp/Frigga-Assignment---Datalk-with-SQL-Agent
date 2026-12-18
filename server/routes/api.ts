import { Router } from 'express';
import type { AgentQueryResponse, CustomDatasetColumn, SuggestedChart } from '../../src/types/datalk.ts';
import {
  addHistory,
  clearHistory,
  createSavedQuery,
  deleteCustomDataset,
  deleteSavedQuery,
  getStorageMode,
  listCustomDatasets,
  listHistory,
  listSavedQueries,
  saveCustomDataset,
  updateSavedQuery,
} from '../db/persistence.ts';
import { generateSqlFromPrompt } from '../services/sqlAgent.ts';
import {
  dropCustomTable,
  executeSqlQuery,
  getSchemaOverview,
  registerCustomTable,
  resetSqlEngine,
} from '../sql/sqlEngine.ts';

export const apiRouter = Router();

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function inferColumnType(values: string[]): 'INTEGER' | 'REAL' | 'TEXT' {
  const nonEmpty = values.filter((v) => v !== '');
  if (nonEmpty.length === 0) return 'TEXT';
  const allInt = nonEmpty.every((v) => /^-?\d+$/.test(v));
  if (allInt) return 'INTEGER';
  const allFloat = nonEmpty.every((v) => /^-?\d+(\.\d+)?$/.test(v));
  if (allFloat) return 'REAL';
  return 'TEXT';
}

apiRouter.get('/health', (_req, res) => {
  try {
    const tables = getSchemaOverview();
    res.json({
      ok: true,
      storageMode: getStorageMode(),
      tableCount: tables.length,
    });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.get('/schema', (_req, res) => {
  try {
    const tables = getSchemaOverview();
    res.json({ tables });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.post('/schema/reset', async (_req, res) => {
  try {
    const customDatasets = await listCustomDatasets();
    await resetSqlEngine(customDatasets);
    const tables = getSchemaOverview();
    res.json({ ok: true, tables });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.get('/schema/:tableName/preview', (req, res) => {
  try {
    const tableName = req.params.tableName.trim();
    if (!/^[a-zA-Z0-9_]+$/.test(tableName)) {
      res.status(400).json({ error: 'Invalid table name.' });
      return;
    }
    const result = executeSqlQuery(`SELECT * FROM "${tableName}" LIMIT 25`);
    res.json({ result });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.post('/datasets/csv', async (req, res) => {
  try {
    const { tableName, description, csvText } = req.body as {
      tableName?: string;
      description?: string;
      csvText?: string;
    };

    if (!tableName || typeof tableName !== 'string') {
      res.status(400).json({ error: 'A valid table name is required.' });
      return;
    }
    const normalizedName = tableName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!/^[a-z][a-z0-9_]{1,40}$/.test(normalizedName)) {
      res.status(400).json({
        error: 'Table name must start with a letter and contain 2–41 lowercase letters, numbers, or underscores.',
      });
      return;
    }

    if (!csvText || typeof csvText !== 'string') {
      res.status(400).json({ error: 'CSV content is required.' });
      return;
    }

    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 2) {
      res.status(400).json({ error: 'CSV must include a header row and at least one data row.' });
      return;
    }
    if (lines.length > 1001) {
      res.status(400).json({ error: 'CSV upload is limited to 1,000 rows per dataset.' });
      return;
    }

    const rawHeaders = parseCsvLine(lines[0]);
    const sanitizedHeaders = rawHeaders.map((h, i) => {
      const clean = h
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '');
      if (!clean || /^[0-9]/.test(clean)) return `col_${i + 1}`;
      return clean;
    });

    const seen = new Set<string>();
    const uniqueHeaders = sanitizedHeaders.map((h) => {
      let candidate = h;
      let suffix = 2;
      while (seen.has(candidate)) {
        candidate = `${h}_${suffix}`;
        suffix += 1;
      }
      seen.add(candidate);
      return candidate;
    });

    const parsedRawRows = lines.slice(1).map((line) => parseCsvLine(line));

    const columns: CustomDatasetColumn[] = uniqueHeaders.map((name, colIdx) => {
      const colValues = parsedRawRows.map((row) => row[colIdx] ?? '');
      return {
        name,
        type: inferColumnType(colValues),
      };
    });

    const rows = parsedRawRows.map((rawRow) => {
      const record: Record<string, string | number | null> = {};
      columns.forEach((col, colIdx) => {
        const rawVal = rawRow[colIdx] ?? '';
        if (rawVal === '') {
          record[col.name] = null;
        } else if (col.type === 'INTEGER') {
          record[col.name] = Number.parseInt(rawVal, 10);
        } else if (col.type === 'REAL') {
          record[col.name] = Number.parseFloat(rawVal);
        } else {
          record[col.name] = rawVal;
        }
      });
      return record;
    });

    const savedRecord = await saveCustomDataset({
      tableName: normalizedName,
      description: (description || 'Imported CSV dataset').trim(),
      columns,
      rows,
    });

    registerCustomTable(savedRecord);
    const tables = getSchemaOverview();
    res.status(201).json({ dataset: savedRecord, tables });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.delete('/datasets/:tableName', async (req, res) => {
  try {
    const tableName = req.params.tableName.trim();
    dropCustomTable(tableName);
    await deleteCustomDataset(tableName);
    const tables = getSchemaOverview();
    res.json({ tables });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

apiRouter.post('/agent/ask', async (req, res) => {
  const { prompt, autoExecute = true } = req.body as { prompt?: string; autoExecute?: boolean };

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    res.status(400).json({ error: 'Please enter a natural-language question or command.' });
    return;
  }

  const trimmedPrompt = prompt.trim();

  try {
    let plan = await generateSqlFromPrompt(trimmedPrompt);

    if (!autoExecute) {
      const response: AgentQueryResponse = {
        prompt: trimmedPrompt,
        sql: plan.sql,
        explanation: plan.explanation,
        suggestedChart: plan.suggestedChart,
        followUpQuestions: plan.followUpQuestions,
      };
      res.json(response);
      return;
    }

    let result;
    let execError: string | undefined;

    try {
      result = executeSqlQuery(plan.sql);
    } catch (firstErr) {
      try {
        plan = await generateSqlFromPrompt(trimmedPrompt, {
          sql: plan.sql,
          error: (firstErr as Error).message,
        });
        result = executeSqlQuery(plan.sql);
      } catch (retryErr) {
        execError = (retryErr as Error).message;
      }
    }

    const historyEntry = await addHistory({
      prompt: trimmedPrompt,
      sql: plan.sql,
      explanation: plan.explanation,
      rowCount: result ? result.rowCount : 0,
      executionTimeMs: result ? result.executionTimeMs : 0,
      status: execError ? 'error' : 'success',
      errorMessage: execError,
      suggestedChart: plan.suggestedChart,
    });

    const tables = getSchemaOverview();

    const response: AgentQueryResponse = {
      prompt: trimmedPrompt,
      sql: plan.sql,
      explanation: plan.explanation,
      suggestedChart: plan.suggestedChart,
      followUpQuestions: plan.followUpQuestions,
      result,
      tables,
      error: execError,
      historyId: historyEntry.id,
    };

    res.status(execError ? 422 : 200).json(response);
  } catch (err) {
    const message = (err as Error).message || 'Failed to generate SQL.';
    res.status(502).json({ error: message });
  }
});

apiRouter.post('/queries/execute', async (req, res) => {
  const { sql, prompt, explanation, suggestedChart } = req.body as {
    sql?: string;
    prompt?: string;
    explanation?: string;
    suggestedChart?: SuggestedChart;
  };

  if (!sql || typeof sql !== 'string' || !sql.trim()) {
    res.status(400).json({ error: 'SQL statement cannot be empty.' });
    return;
  }

  try {
    const result = executeSqlQuery(sql);
    const historyEntry = await addHistory({
      prompt: (prompt || '').trim(),
      sql: sql.trim(),
      explanation: (explanation || '').trim(),
      rowCount: result.rowCount,
      executionTimeMs: result.executionTimeMs,
      status: 'success',
      suggestedChart,
    });
    const tables = getSchemaOverview();
    res.json({ result, tables, historyId: historyEntry.id });
  } catch (err) {
    const errMsg = (err as Error).message;
    await addHistory({
      prompt: (prompt || '').trim(),
      sql: sql.trim(),
      explanation: (explanation || '').trim(),
      rowCount: 0,
      executionTimeMs: 0,
      status: 'error',
      errorMessage: errMsg,
      suggestedChart,
    });
    res.status(400).json({ error: errMsg });
  }
});

apiRouter.get('/history', async (req, res) => {
  try {
    const limitParam = Number.parseInt(String(req.query.limit || '50'), 10);
    const limit = Number.isNaN(limitParam) ? 50 : Math.min(Math.max(limitParam, 1), 100);
    const items = await listHistory(limit);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.delete('/history', async (_req, res) => {
  try {
    await clearHistory();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.get('/saved', async (_req, res) => {
  try {
    const items = await listSavedQueries();
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.post('/saved', async (req, res) => {
  try {
    const { title, description, prompt, sql, suggestedChart } = req.body as {
      title?: string;
      description?: string;
      prompt?: string;
      sql?: string;
      suggestedChart?: SuggestedChart;
    };

    if (!title || !title.trim()) {
      res.status(400).json({ error: 'Query title is required.' });
      return;
    }
    if (!sql || !sql.trim()) {
      res.status(400).json({ error: 'SQL query is required.' });
      return;
    }

    const item = await createSavedQuery({
      title,
      description,
      prompt,
      sql,
      suggestedChart,
    });
    res.status(201).json({ item });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.patch('/saved/:id', async (req, res) => {
  try {
    const { title, description, prompt, sql, suggestedChart } = req.body as {
      title?: string;
      description?: string;
      prompt?: string;
      sql?: string;
      suggestedChart?: SuggestedChart;
    };

    const updated = await updateSavedQuery(req.params.id, {
      ...(title !== undefined ? { title: title.trim() } : {}),
      ...(description !== undefined ? { description: description.trim() } : {}),
      ...(prompt !== undefined ? { prompt: prompt.trim() } : {}),
      ...(sql !== undefined ? { sql: sql.trim() } : {}),
      ...(suggestedChart !== undefined ? { suggestedChart } : {}),
    });

    if (!updated) {
      res.status(404).json({ error: 'Saved query not found.' });
      return;
    }
    res.json({ item: updated });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

apiRouter.delete('/saved/:id', async (req, res) => {
  try {
    const deleted = await deleteSavedQuery(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Saved query not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});
