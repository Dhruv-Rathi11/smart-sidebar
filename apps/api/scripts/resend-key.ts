import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { generateLicenseKey, sha256Hex } from '../src/lib/crypto';
import { sendLicenseEmail } from '../src/lib/email';
import { isValidEmail } from './waitlist';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiDir = path.resolve(__dirname, '..');

function loadDevVars(): Record<string, string> {
  const devVarsPath = path.resolve(apiDir, '.dev.vars');
  const vars: Record<string, string> = {};
  if (fs.existsSync(devVarsPath)) {
    const lines = fs.readFileSync(devVarsPath, 'utf-8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        vars[trimmed.slice(0, eqIdx).trim()] = trimmed.slice(eqIdx + 1).trim();
      }
    }
  }
  return vars;
}

function runD1Query(sql: string, isRemote: boolean): any[] {
  const target = isRemote ? '--remote' : '--local';
  const tmpFileName = `.tmp_resend_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.sql`;
  const tmpFilePath = path.resolve(apiDir, tmpFileName);

  try {
    fs.writeFileSync(tmpFilePath, sql, 'utf-8');
    const command = `pnpm exec wrangler d1 execute slimbar ${target} --json --file ${tmpFileName}`;
    const stdout = execSync(command, {
      cwd: apiDir,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const parsed = JSON.parse(stdout);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed[0].results || [];
    }
    return [];
  } catch (err: any) {
    console.error('[D1 Query Execution Failed]', err.message);
    return [];
  } finally {
    if (fs.existsSync(tmpFilePath)) {
      fs.unlinkSync(tmpFilePath);
    }
  }
}

async function promptUser(question: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

export async function resendLicenseKey(targetEmail?: string, isRemote: boolean = false) {
  let email = targetEmail;
  if (!email) {
    email = await promptUser('Enter customer email address to regenerate and resend license key: ');
  }

  email = email.toLowerCase().trim();
  if (!isValidEmail(email)) {
    console.error('❌ Error: Invalid email address.');
    process.exit(1);
  }

  console.log(`🔍 Searching for active license for ${email} (${isRemote ? 'REMOTE' : 'LOCAL'})...`);
  const safeEmail = email.replace(/'/g, "''");
  const rows = runD1Query(
    `SELECT id, plan, status, expires_at FROM licenses WHERE email = '${safeEmail}' ORDER BY created_at DESC LIMIT 1;`,
    isRemote
  );

  if (rows.length === 0) {
    console.error(`❌ No license record found for email: ${email}`);
    process.exit(1);
  }

  const license = rows[0];
  console.log(`📋 Found license: Plan=${license.plan}, Status=${license.status}`);

  if (license.status === 'refunded') {
    console.error(`❌ Cannot regenerate key for a refunded license.`);
    process.exit(1);
  }

  // 1. Generate new license key
  const newKey = generateLicenseKey();
  const newHash = await sha256Hex(newKey);

  // 2. Update DB with new hash
  console.log('🔄 Updating database with new key hash...');
  runD1Query(
    `UPDATE licenses SET key_hash = '${newHash}' WHERE id = '${license.id}';`,
    isRemote
  );

  // 3. Send email with new plaintext key
  const devVars = loadDevVars();
  const apiKey = process.env.RESEND_API_KEY || devVars.RESEND_API_KEY;

  if (!apiKey) {
    console.warn('⚠️ RESEND_API_KEY not found in environment or .dev.vars.');
    console.log(`✅ Key regenerated successfully. (Email skipped because no Resend API key was provided)`);
    return;
  }

  console.log('📧 Sending license email via Resend...');
  const sent = await sendLicenseEmail({
    apiKey,
    to: email,
    licenseKey: newKey,
  });

  if (sent) {
    console.log(`✅ Success: Regenerated key and dispatched email to ${email}`);
  } else {
    console.error(`⚠️ Key was updated in database, but sending email via Resend failed.`);
  }
}

// CLI Execution
if (process.argv[1] && process.argv[1].endsWith('resend-key.ts')) {
  const args = process.argv.slice(2);
  const isRemote = args.includes('--remote');
  const emailArg = args.find((a) => !a.startsWith('--'));

  resendLicenseKey(emailArg, isRemote).catch((err) => {
    console.error('Fatal CLI Error:', err);
    process.exit(1);
  });
}

