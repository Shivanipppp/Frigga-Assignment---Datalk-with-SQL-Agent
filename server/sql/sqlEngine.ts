import path from 'path';
import initSqlJs from 'sql.js';
import type { Database } from 'sql.js';
import type {
  ColumnSchema,
  CustomDatasetColumn,
  CustomDatasetRecord,
  QueryResult,
  TableSchema,
} from '../../src/types/datalk.ts';
import { SEED_SQL_STATEMENTS, TABLE_DESCRIPTIONS } from './seedData.ts';

const MAX_ROWS_RETURNED = 500;
const CORE_TABLES = new Set(['customers', 'subscriptions', 'orders', 'support_tickets']);

let dbInstance: Database | null = null;
const customDescriptions = new Map<string, string>();

function stripSqlCommentsAndStrings(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'([^']|'')*'/g, "''");
}

export function validateSqlStatement(rawSql: string): {
  valid: boolean;
  normalizedSql: string;
  isMutation: boolean;
  error?: string;
} {
  const trimmed = rawSql.trim();
  if (!trimmed) {
    return { valid: false, normalizedSql: '', isMutation: false, error: 'SQL query cannot be empty.' };
  }

  const withoutTrailingSemicolon = trimmed.replace(/;+\s*$/, '').trim();
  const scrubbed = stripSqlCommentsAndStrings(withoutTrailingSemicolon);

  // Disallow attaching external files or altering internal sqlite_ system tables
  if (/\b(ATTACH|DETACH)\b/i.test(scrubbed)) {
    return {
      valid: false,
      normalizedSql: '',
      isMutation: false,
      error: 'ATTACH and DETACH statements are not supported.',
    };
  }

  if (/\bsqlite_(master|schema|temp_master)\b/i.test(scrubbed) && /\b(DROP|DELETE|UPDATE|INSERT)\b/i.test(scrubbed)) {
    return {
      valid: false,
      normalizedSql: '',
      isMutation: false,
      error: 'Modifying internal SQLite catalog tables is not permitted.',
    };
  }

  const normalizedWhitespace = scrubbed.replace(/\s+/g, ' ').trim();
  const firstTokenMatch = normalizedWhitespace.match(/^([a-zA-Z]+)/);
  const firstKeyword = firstTokenMatch ? firstTokenMatch[1].toUpperCase() : '';

  const allowedFirst = new Set([
    'SELECT',
    'WITH',
    'PRAGMA',
    'INSERT',
    'UPDATE',
    'DELETE',
    'REPLACE',
    'CREATE',
    'ALTER',
    'DROP',
  ]);

  if (!allowedFirst.has(firstKeyword)) {
    return {
      valid: false,
      normalizedSql: '',
      isMutation: false,
      error: `Unsupported SQL command "${firstKeyword || 'UNKNOWN'}". Supported: SELECT, WITH, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, PRAGMA.`,
    };
  }

  const isMutation =
    firstKeyword !== 'SELECT' &&
    firstKeyword !== 'WITH' &&
    firstKeyword !== 'PRAGMA';

  return {
    valid: true,
    normalizedSql: withoutTrailingSemicolon,
    isMutation,
  };
}

export async function initSqlEngine(customDatasets: CustomDatasetRecord[] = []): Promise<Database> {
  if (dbInstance) {
    return dbInstance;
  }

  const SQL = await initSqlJs({
    locateFile: (file: string) => path.resolve(process.cwd(), 'node_modules/sql.js/dist', file),
  });

  const db = new SQL.Database();
  db.run('PRAGMA foreign_keys = ON;');
  db.run(SEED_SQL_STATEMENTS);

  for (const dataset of customDatasets) {
    try {
      applyCustomTableToDb(db, dataset.tableName, dataset.columns, dataset.rows);
      customDescriptions.set(dataset.tableName, dataset.description || 'User-imported CSV dataset.');
    } catch (err) {
      console.error(`Failed to reload custom dataset "${dataset.tableName}":`, err);
    }
  }

  dbInstance = db;
  return dbInstance;
}

export async function resetSqlEngine(customDatasets: CustomDatasetRecord[] = []): Promise<void> {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
  customDescriptions.clear();
  await initSqlEngine(customDatasets);
}

function getDb(): Database {
  if (!dbInstance) {
    throw new Error('SQL engine has not been initialized yet.');
  }
  return dbInstance;
}

function sanitizeIdentifier(name: string): string {
  const clean = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!clean || /^[0-9]/.test(clean)) {
    return `col_${clean || 'field'}`;
  }
  return clean;
}

function applyCustomTableToDb(
  db: Database,
  rawTableName: string,
  columns: CustomDatasetColumn[],
  rows: Array<Record<string, string | number | null>>,
): void {
  const tableName = sanitizeIdentifier(rawTableName);
  if (CORE_TABLES.has(tableName)) {
    throw new Error(`Cannot overwrite core table "${tableName}". Choose a different table name.`);
  }
  if (!columns.length) {
    throw new Error('At least one column is required to create a table.');
  }

  const colDefs = columns.map((col) => `"${sanitizeIdentifier(col.name)}" ${col.type}`).join(', ');
  db.run(`DROP TABLE IF EXISTS "${tableName}";`);
  db.run(`CREATE TABLE "${tableName}" (${colDefs});`);

  const placeholders = columns.map(() => '?').join(', ');
  const colNames = columns.map((c) => `"${sanitizeIdentifier(c.name)}"`).join(', ');
  const stmt = db.prepare(`INSERT INTO "${tableName}" (${colNames}) VALUES (${placeholders});`);

  db.run('BEGIN TRANSACTION;');
  try {
    for (const row of rows) {
      const values = columns.map((col) => {
        const val = row[col.name];
        if (val === undefined || val === null || val === '') return null;
        if (col.type === 'INTEGER') {
          const parsed = Number.parseInt(String(val), 10);
          return Number.isNaN(parsed) ? null : parsed;
        }
        if (col.type === 'REAL') {
          const parsed = Number.parseFloat(String(val));
          return Number.isNaN(parsed) ? null : parsed;
        }
        return String(val);
      });
      stmt.run(values);
    }
    db.run('COMMIT;');
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  } finally {
    stmt.free();
  }
}

export function registerCustomTable(dataset: CustomDatasetRecord): void {
  const db = getDb();
  applyCustomTableToDb(db, dataset.tableName, dataset.columns, dataset.rows);
  customDescriptions.set(dataset.tableName, dataset.description || 'User-imported CSV dataset.');
}

export function dropCustomTable(tableName: string): void {
  const db = getDb();
  const safeName = sanitizeIdentifier(tableName);
  if (CORE_TABLES.has(safeName)) {
    throw new Error(`Core table "${safeName}" cannot be deleted.`);
  }
  db.run(`DROP TABLE IF EXISTS "${safeName}";`);
  customDescriptions.delete(safeName);
}

export function executeSqlQuery(rawSql: string): QueryResult {
  const validation = validateSqlStatement(rawSql);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid SQL query.');
  }

  const db = getDb();
  const start = performance.now();
  const resultSets = db.exec(validation.normalizedSql);
  const elapsedMs = Number((performance.now() - start).toFixed(2));
  const modified = validation.isMutation ? db.getRowsModified() : 0;

  if (!resultSets.length) {
    if (validation.isMutation) {
      return {
        columns: ['status', 'rows_affected', 'execution_ms'],
        rows: [
          {
            status: 'Statement executed successfully',
            rows_affected: modified,
            execution_ms: elapsedMs,
          },
        ],
        rowCount: 1,
        totalMatchedRows: 1,
        truncated: false,
        executionTimeMs: elapsedMs,
        statementType: 'mutation',
        rowsAffected: modified,
      };
    }

    return {
      columns: [],
      rows: [],
      rowCount: 0,
      totalMatchedRows: 0,
      truncated: false,
      executionTimeMs: elapsedMs,
      statementType: 'query',
      rowsAffected: 0,
    };
  }

  const primary = resultSets[resultSets.length - 1];
  const columns = primary.columns;
  const totalMatchedRows = primary.values.length;
  const truncated = totalMatchedRows > MAX_ROWS_RETURNED;
  const slicedValues = truncated ? primary.values.slice(0, MAX_ROWS_RETURNED) : primary.values;

  const rows: Array<Record<string, string | number | null>> = slicedValues.map((tuple) => {
    const record: Record<string, string | number | null> = {};
    columns.forEach((colName, idx) => {
      const cell = tuple[idx];
      if (cell === undefined) {
        record[colName] = null;
      } else if (cell instanceof Uint8Array) {
        record[colName] = '[binary]';
      } else {
        record[colName] = cell;
      }
    });
    return record;
  });

  return {
    columns,
    rows,
    rowCount: rows.length,
    totalMatchedRows,
    truncated,
    executionTimeMs: elapsedMs,
    statementType: validation.isMutation ? 'mutation' : 'query',
    rowsAffected: modified,
  };
}

export function getSchemaOverview(): TableSchema[] {
  const db = getDb();
  const tablesRes = db.exec(
    `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;`,
  );

  if (!tablesRes.length) return [];

  const tables: TableSchema[] = [];

  for (const row of tablesRes[0].values) {
    const tableName = String(row[0]);
    const infoRes = db.exec(`PRAGMA table_info("${tableName}");`);
    const fkRes = db.exec(`PRAGMA foreign_key_list("${tableName}");`);
    const countRes = db.exec(`SELECT COUNT(*) FROM "${tableName}";`);

    const fkMap = new Map<string, { table: string; column: string }>();
    if (fkRes.length) {
      for (const fkRow of fkRes[0].values) {
        const targetTable = String(fkRow[2]);
        const fromCol = String(fkRow[3]);
        const toCol = String(fkRow[4]);
        fkMap.set(fromCol, { table: targetTable, column: toCol });
      }
    }

    const columns: ColumnSchema[] = [];
    if (infoRes.length) {
      for (const colRow of infoRes[0].values) {
        const colName = String(colRow[1]);
        const colType = String(colRow[2] || 'TEXT');
        const notNull = Number(colRow[3]) === 1;
        const isPk = Number(colRow[5]) > 0;
        columns.push({
          name: colName,
          type: colType,
          nullable: !notNull,
          isPrimaryKey: isPk,
          references: fkMap.get(colName),
        });
      }
    }

    const rowCount = countRes.length && countRes[0].values.length ? Number(countRes[0].values[0][0]) : 0;
    const isCustom = !CORE_TABLES.has(tableName);

    tables.push({
      name: tableName,
      rowCount,
      isCustom,
      description: isCustom
        ? customDescriptions.get(tableName) || 'User-created or imported dataset.'
        : TABLE_DESCRIPTIONS[tableName] || '',
      columns,
    });
  }

  const order = ['customers', 'subscriptions', 'orders', 'support_tickets'];
  tables.sort((a, b) => {
    const idxA = order.indexOf(a.name);
    const idxB = order.indexOf(b.name);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  return tables;
}

export function getSchemaContextForAgent(): string {
  const schema = getSchemaOverview();
  const db = getDb();

  return schema
    .map((table) => {
      const colLines = table.columns
        .map((c) => {
          const flags = [
            c.isPrimaryKey ? 'PRIMARY KEY' : '',
            c.references ? `REFERENCES ${c.references.table}(${c.references.column})` : '',
          ]
            .filter(Boolean)
            .join(', ');
          return `  - ${c.name} (${c.type}${flags ? `, ${flags}` : ''})`;
        })
        .join('\n');

      const sampleRes = db.exec(`SELECT * FROM "${table.name}" LIMIT 2;`);
      let sampleText = '';
      if (sampleRes.length && sampleRes[0].values.length) {
        const cols = sampleRes[0].columns;
        const sampleRows = sampleRes[0].values.map((vals) => {
          const obj: Record<string, unknown> = {};
          cols.forEach((col, i) => {
            obj[col] = vals[i];
          });
          return JSON.stringify(obj);
        });
        sampleText = `\n  Sample rows:\n    ${sampleRows.join('\n    ')}`;
      }

      return `Table "${table.name}" (${table.rowCount} rows) — ${table.description}\nColumns:\n${colLines}${sampleText}`;
    })
    .join('\n\n');
}
