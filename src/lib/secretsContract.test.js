import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static secrets contract.
 *
 * Every file that ships in the project ZIP is scanned for the shapes of real
 * credentials. A match means a secret would be handed to the user, GitHub or a
 * reader of the documentation — the exact failure mode requirement 6 forbids.
 *
 * The scanner deliberately runs on source files only: `.env` (git-ignored, not
 * shipped) and `node_modules`/`dist` (not shipped) are excluded.
 */

const root = process.cwd();

const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.vscode', 'screenshots', 'coverage']);
const SKIP_FILES = new Set(['.env', 'package-lock.json']);

const CREDENTIAL_SHAPES = [
  {
    name: 'Telegram bot token',
    pattern: /\b\d{8,10}:[A-Za-z0-9_-]{30,}\b/,
  },
  {
    name: 'JWT (anon / service_role key)',
    pattern: /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  },
  {
    name: 'Supabase secret key',
    pattern: /sb_secret_[A-Za-z0-9_-]{10,}/,
  },
  {
    name: 'hard-coded dispatch secret',
    pattern: /dispatch_secret\s*[:=]\s*'[0-9a-f]{32,}'/i,
  },
];

function shippedFiles(directory = root, collected = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    const relative = path.relative(root, full);

    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      shippedFiles(full, collected);
      continue;
    }

    if (SKIP_FILES.has(entry.name)) continue;
    if (/\.(png|jpg|jpeg|woff2?|zip|ico|svg)$/i.test(entry.name)) continue;
    if (fs.statSync(full).size > 512 * 1024) continue;

    collected.push(relative);
  }
  return collected;
}

describe('shipped files contain no credentials', () => {
  it('scans the project', () => {
    const files = shippedFiles();
    expect(files).toContain('src/services/telegramReport.js');
    expect(files).toContain('supabase/migrations/0008_telegram_notifications.sql');
    expect(files).not.toContain('.env');
    expect(files.length).toBeGreaterThan(100);
  });

  it('finds no bot token, JWT, secret key or hard-coded dispatch secret', () => {
    const offenders = [];

    for (const file of shippedFiles()) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      for (const shape of CREDENTIAL_SHAPES) {
        if (shape.pattern.test(text)) {
          offenders.push(`${file} (${shape.name})`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it('keeps the bot token and service key out of the frontend bundle sources', () => {
    // Test files are excluded: they are not bundled, and the contract test
    // itself has to name the variables it looks for.
    const frontend = shippedFiles(path.join(root, 'src')).filter((file) => !/\.test\.jsx?$/.test(file));
    expect(frontend.length).toBeGreaterThan(30);
    for (const file of frontend) {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      expect(text, file).not.toMatch(/TELEGRAM_BOT_TOKEN|TELEGRAM_DISPATCH_SECRET|SUPABASE_SERVICE_ROLE_KEY|Deno\.env/);
    }
  });
});

describe('Supabase configuration contract', () => {
  const config = fs.readFileSync(path.join(root, 'supabase/config.toml'), 'utf8');

  it('lets the database call telegram-notify and the browser call auth-event', () => {
    expect(config).toMatch(/\[functions\.telegram-notify\][\s\S]{0,80}verify_jwt\s*=\s*false/);
    expect(config).toMatch(/\[functions\.auth-event\][\s\S]{0,80}verify_jwt\s*=\s*false/);
  });

  it('leaves the authentication configuration exactly as delivered', () => {
    // Requirement 5: email confirmation and sign-up settings are not touched.
    expect(config).toMatch(/\[auth\.email\][\s\S]{0,160}enable_signup\s*=\s*true/);
    expect(config).toMatch(/\[auth\.email\][\s\S]{0,160}enable_confirmations\s*=\s*false/);
    expect(config).toMatch(/\[auth\][\s\S]{0,400}enable_signup\s*=\s*true/);
  });
});

describe('migration history', () => {
  const migrations = fs
    .readdirSync(path.join(root, 'supabase/migrations'))
    .filter((file) => file.endsWith('.sql'))
    .sort();

  it('keeps 0001–0010 in place and only appends numbered feature migrations', () => {
    // The ten delivered migrations are fixed: nothing may be renamed, removed or
    // reordered. Later work is additive and must keep the 00NN_name.sql shape.
    expect(migrations.slice(0, 10)).toEqual([
      '0001_enums.sql',
      '0002_core_tables.sql',
      '0003_functions_triggers.sql',
      '0004_rls_policies.sql',
      '0005_admin_bootstrap.sql',
      '0006_security_hardening.sql',
      '0007_admin_provisioning.sql',
      '0008_telegram_notifications.sql',
      '0009_notification_details.sql',
      '0010_parking_bookings.sql',
    ]);

    for (const file of migrations.slice(10)) {
      expect(file, file).toMatch(/^00(1[1-9]|[2-9][0-9])_[a-z0-9_]+\.sql$/);
    }
  });

  it('adds no DDL to 0001–0007', () => {
    for (const file of migrations.slice(0, 7)) {
      const text = fs.readFileSync(path.join(root, 'supabase/migrations', file), 'utf8');
      expect(text, file).not.toMatch(/telegram/i);
    }
  });
});
