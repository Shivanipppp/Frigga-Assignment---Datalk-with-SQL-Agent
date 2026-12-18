export type ChartType = 'bar' | 'line' | 'metric' | 'table';

export interface SuggestedChart {
  type: ChartType;
  xKey?: string;
  yKey?: string;
  title?: string;
}

export interface ColumnSchema {
  name: string;
  type: string;
  nullable: boolean;
  isPrimaryKey: boolean;
  references?: {
    table: string;
    column: string;
  };
}

export interface TableSchema {
  name: string;
  rowCount: number;
  isCustom: boolean;
  description: string;
  columns: ColumnSchema[];
}

export interface QueryResult {
  columns: string[];
  rows: Array<Record<string, string | number | null>>;
  rowCount: number;
  totalMatchedRows: number;
  truncated: boolean;
  executionTimeMs: number;
  statementType?: 'query' | 'mutation';
  rowsAffected?: number;
}

export interface AgentQueryResponse {
  prompt: string;
  sql: string;
  explanation: string;
  suggestedChart: SuggestedChart;
  followUpQuestions: string[];
  result?: QueryResult;
  tables?: TableSchema[];
  error?: string;
  historyId?: string;
}

export interface QueryHistoryItem {
  id: string;
  prompt: string;
  sql: string;
  explanation: string;
  rowCount: number;
  executionTimeMs: number;
  status: 'success' | 'error';
  errorMessage?: string;
  suggestedChart?: SuggestedChart;
  createdAt: string;
}

export interface SavedQueryItem {
  id: string;
  title: string;
  description: string;
  prompt: string;
  sql: string;
  suggestedChart?: SuggestedChart;
  createdAt: string;
  updatedAt: string;
}

export interface CustomDatasetColumn {
  name: string;
  type: 'TEXT' | 'INTEGER' | 'REAL';
}

export interface CustomDatasetRecord {
  id: string;
  tableName: string;
  description: string;
  columns: CustomDatasetColumn[];
  rows: Array<Record<string, string | number | null>>;
  createdAt: string;
}
