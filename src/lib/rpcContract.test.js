import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static contract test: every RPC the client calls must exist in the migrations,
 * and every argument name must match the SQL function signature. This catches the
 * class of bug that a live database would otherwise catch at runtime — and it runs
 * without credentials.
 */

const root = process.cwd();
const migrationDir = path.join(root, 'supabase/migrations');

const sql = fs
  .readdirSync(migrationDir)
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .map((file) => fs.readFileSync(path.join(migrationDir, file), 'utf8'))
  .join('\n');

function functionParams(name) {
  const pattern = new RegExp(
    `create or replace function public\\.${name}\\s*\\(([\\s\\S]*?)\\)\\s*\\nreturns`,
    'i',
  );
  const match = sql.match(pattern);
  if (!match) return null;
  return match[1]
    .split(',')
    .map((part) => part.trim().split(/\s+/)[0])
    .filter(Boolean);
}

const serviceFiles = [
  'src/services/parkingService.js',
  'src/services/feedbackService.js',
  'src/services/authService.js',
];

const calls = [];
for (const file of serviceFiles) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const rpcPattern = /\.rpc\(\s*'([a-z_]+)'\s*,\s*\{([\s\S]*?)\}\s*\)/g;
  let match = rpcPattern.exec(source);
  while (match) {
    const args = Object.keys(
      Object.fromEntries(
        match[2]
          .split(',')
          .map((line) => line.trim())
          .filter((line) => line.includes(':'))
          .map((line) => [line.split(':')[0].trim(), true]),
      ),
    );
    calls.push({ file, name: match[1], args });
    match = rpcPattern.exec(source);
  }
}

describe('RPC contract', () => {
  it('finds the RPC calls in the service layer', () => {
    expect(calls.length).toBeGreaterThanOrEqual(6);
  });

  it('every called function exists in the migrations', () => {
    for (const call of calls) {
      expect(functionParams(call.name), `${call.name} (${call.file})`).not.toBeNull();
    }
  });

  it('every argument matches the SQL signature', () => {
    for (const call of calls) {
      const params = functionParams(call.name) || [];
      for (const arg of call.args) {
        expect(params, `${call.name} missing ${arg}`).toContain(arg);
      }
    }
  });

  it('privileged writes no longer go directly to the tables from the client', () => {
    const privileged = ['parking_locations', 'parking_status', 'buildings', 'feedback'];
    for (const file of serviceFiles) {
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      for (const table of privileged) {
        const write = new RegExp(`\\.from\\(\\s*'${table}'\\s*\\)[\\s\\S]{0,120}\\.(insert|update|delete|upsert)\\(`);
        expect(source, `${file} still writes ${table} directly`).not.toMatch(write);
      }
    }
    // The own-profile fallback insert in authService is intentional: only the id,
    // name, email, registration number and vehicle preference are granted.
  });

  it('the migration removes direct write grants', () => {
    expect(sql).toMatch(/revoke insert, update, delete on public\.parking_locations from authenticated/i);
    expect(sql).toMatch(/revoke insert, update, delete on public\.parking_status from authenticated/i);
    expect(sql).toMatch(/revoke insert, update, delete on public\.feedback from authenticated/i);
  });
});
