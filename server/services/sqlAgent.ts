import { GoogleGenAI } from '@google/genai';
import type { SuggestedChart } from '../../src/types/datalk.ts';
import { getSchemaContextForAgent } from '../sql/sqlEngine.ts';

export interface GeneratedSqlPlan {
  sql: string;
  explanation: string;
  suggestedChart: SuggestedChart;
  followUpQuestions: string[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 25000,
    },
  });
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sql: {
      type: 'string',
      description: 'Valid, formatted SQLite SELECT, WITH, INSERT, UPDATE, DELETE, CREATE, ALTER, or DROP query fulfilling the user request.',
    },
    explanation: {
      type: 'string',
      description: 'Concise 1-2 sentence explanation of how the SQL query joins, filters, aggregates, or modifies the data.',
    },
    suggestedChart: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['bar', 'line', 'metric', 'table'],
          description: 'Best visualization type for the returned columns.',
        },
        xKey: {
          type: 'string',
          description: 'Column name to use on the X-axis (for bar or line charts).',
        },
        yKey: {
          type: 'string',
          description: 'Numeric column name to use on the Y-axis (for bar or line charts).',
        },
        title: {
          type: 'string',
          description: 'Short, descriptive chart title.',
        },
      },
      required: ['type'],
    },
    followUpQuestions: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 3 helpful follow-up analytical questions the user can ask next.',
    },
  },
  required: ['sql', 'explanation', 'suggestedChart', 'followUpQuestions'],
};

export async function generateSqlFromPrompt(
  prompt: string,
  previousSqlError?: { sql: string; error: string },
): Promise<GeneratedSqlPlan> {
  const ai = getGeminiClient();
  const schemaContext = getSchemaContextForAgent();

  const systemInstruction = [
    'You are Datalk, an expert full-access SQL database agent that translates natural-language requests into clean, accurate SQLite 3 SQL statements.',
    'Rules:',
    '1. Generate valid SQLite 3 SQL. You support BOTH read queries (SELECT, WITH ... SELECT) AND write/DDL operations (INSERT, UPDATE, DELETE, CREATE TABLE, ALTER TABLE, DROP TABLE) whenever the user asks to add, modify, delete, or create data or tables.',
    '2. When inserting, updating, or deleting rows, you may use RETURNING * (supported in SQLite 3.35+) when helpful so the user immediately sees the affected rows.',
    '3. For existing tables, use ONLY the exact table and column names provided in the database schema below (unless creating a new table or adding a column).',
    '4. Always give aggregated or calculated columns clear snake_case aliases (e.g., total_revenue, avg_csat).',
    '5. When grouping by month on ISO date strings (YYYY-MM-DD), use substr(col, 1, 7) AS month.',
    '6. Format the SQL cleanly with line breaks and indentation so it is easy to read in an editor.',
    '7. Keep explanations direct and concise (1-2 sentences).',
    '',
    'DATABASE SCHEMA:',
    schemaContext,
  ].join('\n');

  const userInput = previousSqlError
    ? `Original question: ${prompt}\n\nYour previous SQL failed with an error.\nPrevious SQL:\n${previousSqlError.sql}\n\nSQLite Error:\n${previousSqlError.error}\n\nFix the SQL query so it executes cleanly against the schema.`
    : prompt;

  const interaction = await ai.interactions.create({
    model: 'gemini-3.5-flash-lite',
    input: userInput,
    system_instruction: systemInstruction,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: RESPONSE_SCHEMA,
    },
    store: false,
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response while generating SQL.');
  }

  let parsed: Partial<GeneratedSqlPlan>;
  try {
    parsed = JSON.parse(rawText) as Partial<GeneratedSqlPlan>;
  } catch {
    throw new Error('Gemini returned malformed JSON output.');
  }

  if (!parsed.sql || typeof parsed.sql !== 'string') {
    throw new Error('Generated plan did not contain a valid SQL query.');
  }

  return {
    sql: parsed.sql.trim(),
    explanation: typeof parsed.explanation === 'string' ? parsed.explanation.trim() : '',
    suggestedChart: parsed.suggestedChart?.type
      ? parsed.suggestedChart
      : { type: 'table', title: 'Query Results' },
    followUpQuestions: Array.isArray(parsed.followUpQuestions)
      ? parsed.followUpQuestions.filter((q): q is string => typeof q === 'string').slice(0, 3)
      : [],
  };
}
