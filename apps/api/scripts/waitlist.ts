import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiDir = path.resolve(__dirname, '..');

// RFC 5322-compliant simple email regex validation
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export function isValidEmail(email: string): boolean {
  if (!email || email.length > 254) return false;
  return EMAIL_REGEX.test(email.trim());
}

export function escapeSql(str: string): string {
  return str.replace(/'/g, "''");
}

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
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim();
        vars[key] = val;
      }
    }
  }
  return vars;
}

function runD1Query(sql: string, isRemote: boolean): any[] {
  const target = isRemote ? '--remote' : '--local';
  const tmpFileName = `.tmp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.sql`;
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
    if (Array.isArray(parsed) && parsed[0]?.results) {
      return parsed[0].results;
    }
    return [];
  } catch (err: any) {
    const stderr = err.stderr ? err.stderr.toString() : err.message;
    throw new Error(`D1 execution failed: ${stderr.replace(/Bearer\s+[A-Za-z0-9_-]+/g, 'Bearer [REDACTED]')}`);
  } finally {
    if (fs.existsSync(tmpFilePath)) {
      try {
        fs.unlinkSync(tmpFilePath);
      } catch {}
    }
  }
}

async function confirmIfRemote(isRemote: boolean, actionDescription: string): Promise<void> {
  if (!isRemote) return;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(
      `\n⚠️  CAUTION: You are about to perform [${actionDescription}] on the REMOTE production database!\nType 'YES' to proceed: `,
      (answer) => {
        rl.close();
        if (answer.trim() !== 'YES') {
          console.log('\n❌ Aborted. Did not type "YES". No changes were made to the remote database.\n');
          process.exit(1);
        }
        resolve();
      }
    );
  });
}

function formatDate(timestamp: any): string {
  if (!timestamp || timestamp === 'null' || Number(timestamp) === 0) return '-';
  const num = Number(timestamp);
  if (isNaN(num)) return '-';
  return new Date(num).toISOString().slice(0, 19).replace('T', ' ');
}

// Command implementations

async function handleList(args: string[], isRemote: boolean) {
  let filter = (args[0] || 'all').toLowerCase();
  let whereClause = '';

  if (filter === 'pending') {
    whereClause = "WHERE status = 'pending'";
  } else if (filter === 'approved') {
    whereClause = "WHERE status = 'approved'";
  } else if (filter === 'rejected') {
    whereClause = "WHERE status = 'rejected'";
  } else if (filter !== 'all') {
    console.warn(`Unknown filter '${filter}', defaulting to 'all'.`);
    filter = 'all';
  }

  const sql = `SELECT email, source, created_at, status, approved_at, invited_at FROM waitlist ${whereClause} ORDER BY created_at ASC;`;
  const results = runD1Query(sql, isRemote);

  console.log(`\n📋 Waitlist (${isRemote ? 'REMOTE' : 'LOCAL'} - filter: ${filter}) [${results.length} entries]`);
  if (results.length === 0) {
    console.log('No waitlist entries found.\n');
    return;
  }

  const tableData = results.map((r: any) => ({
    email: r.email,
    source: r.source || '(direct)',
    'joined date': formatDate(r.created_at),
    status: r.status || 'pending',
    'approved at': formatDate(r.approved_at),
    'invited at': formatDate(r.invited_at),
  }));

  console.table(tableData);

  const pendingCount = results.filter((r: any) => r.status === 'pending').length;
  const approvedCount = results.filter((r: any) => r.status === 'approved').length;
  const rejectedCount = results.filter((r: any) => r.status === 'rejected').length;
  const invitedCount = results.filter((r: any) => r.invited_at && r.invited_at !== 'null').length;
  console.log(`Summary: ${pendingCount} pending, ${approvedCount} approved (${invitedCount} invited), ${rejectedCount} rejected\n`);
}

async function handleApprove(args: string[], isRemote: boolean) {
  if (args.length === 0) {
    console.error('Error: specify email(s) or --first N to approve.');
    console.log('Usage: approve <email> [email...] | approve --first N');
    process.exit(1);
  }

  let emailsToApprove: string[] = [];

  if (args[0] === '--first') {
    const count = parseInt(args[1] || '', 10);
    if (isNaN(count) || count <= 0) {
      console.error('Error: --first requires a positive integer argument, e.g. approve --first 5');
      process.exit(1);
    }

    const rows = runD1Query(`SELECT email FROM waitlist WHERE status = 'pending' ORDER BY created_at ASC LIMIT ${count};`, isRemote);
    if (rows.length === 0) {
      console.log('No pending waitlist entries found to approve.');
      return;
    }
    emailsToApprove = rows.map((r: any) => r.email);
  } else {
    // List of emails
    for (const email of args) {
      if (email.startsWith('-')) continue;
      if (!isValidEmail(email)) {
        console.error(`Error: invalid email address: '${email}'`);
        process.exit(1);
      }
      emailsToApprove.push(email.toLowerCase().trim());
    }
  }

  if (emailsToApprove.length === 0) {
    console.log('No valid emails to approve.');
    return;
  }

  await confirmIfRemote(isRemote, `Approve ${emailsToApprove.length} waitlist entry/entries`);

  const now = Date.now();
  const escapedList = emailsToApprove.map((e) => `'${escapeSql(e)}'`).join(', ');
  const updateSql = `UPDATE waitlist SET status = 'approved', approved_at = ${now} WHERE email IN (${escapedList});`;

  runD1Query(updateSql, isRemote);

  console.log(`\n✅ Successfully approved ${emailsToApprove.length} user(s):`);
  for (const email of emailsToApprove) {
    console.log(`   • ${email}`);
  }
  console.log();
}

async function handleReject(args: string[], isRemote: boolean) {
  if (args.length === 0) {
    console.error('Error: specify email to reject.');
    console.log('Usage: reject <email> [email...]');
    process.exit(1);
  }

  const emailsToReject: string[] = [];
  for (const email of args) {
    if (email.startsWith('-')) continue;
    if (!isValidEmail(email)) {
      console.error(`Error: invalid email address: '${email}'`);
      process.exit(1);
    }
    emailsToReject.push(email.toLowerCase().trim());
  }

  if (emailsToReject.length === 0) {
    console.log('No valid emails to reject.');
    return;
  }

  await confirmIfRemote(isRemote, `Reject ${emailsToReject.length} waitlist entry/entries`);

  const escapedList = emailsToReject.map((e) => `'${escapeSql(e)}'`).join(', ');
  const updateSql = `UPDATE waitlist SET status = 'rejected' WHERE email IN (${escapedList});`;

  runD1Query(updateSql, isRemote);

  console.log(`\n🚫 Successfully rejected ${emailsToReject.length} user(s):`);
  for (const email of emailsToReject) {
    console.log(`   • ${email}`);
  }
  console.log();
}

async function handleExport(args: string[], isRemote: boolean) {
  const sql = `SELECT email, source, approved_at FROM waitlist WHERE status = 'approved' ORDER BY approved_at ASC, created_at ASC;`;
  const results = runD1Query(sql, isRemote);

  const outputPath = path.resolve(process.cwd(), 'waitlist.csv');
  const lines = ['email'];
  for (const row of results) {
    if (row.email) {
      lines.push(row.email);
    }
  }

  fs.writeFileSync(outputPath, lines.join('\n') + '\n', 'utf-8');

  console.log(`\n📄 Exported ${results.length} approved email(s) to:`);
  console.log(`   ${outputPath}`);
  console.log(`   (Ready to copy/paste into Google Cloud OAuth Test Users list)\n`);
}

async function handleInvite(args: string[], isRemote: boolean) {
  const devVars = loadDevVars();
  const resendApiKey = process.env.RESEND_API_KEY || devVars.RESEND_API_KEY || '';
  const fromEmail = process.env.FROM_EMAIL || devVars.FROM_EMAIL || 'SlimBar <beta@slimbar.dev>';
  const betaLink = process.env.BETA_LINK || devVars.BETA_LINK || 'https://slimbar.dev/beta-download';

  const isDummy = !resendApiKey || resendApiKey === 'dummy' || resendApiKey.startsWith('dummy');

  const sql = `SELECT email, source FROM waitlist WHERE status = 'approved' AND (invited_at IS NULL OR invited_at = 'null' OR invited_at = 0) ORDER BY approved_at ASC;`;
  const pendingInvites = runD1Query(sql, isRemote);

  if (pendingInvites.length === 0) {
    console.log('\n✨ No pending invites. All approved users have already received invitations.\n');
    return;
  }

  await confirmIfRemote(isRemote, `Send invitations to ${pendingInvites.length} approved user(s)`);

  console.log(`\n📬 Processing invites for ${pendingInvites.length} approved user(s)...`);
  if (isDummy) {
    console.log('⚠️  [SIMULATION MODE] RESEND_API_KEY is dummy or not configured. Printing preview of emails without sending over network.\n');
  }

  let successCount = 0;

  for (const user of pendingInvites) {
    const email = user.email;
    const subject = "You're in! Welcome to SlimBar Beta ⚡";
    const bodyHtml = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #1e293b; line-height: 1.6;">
        <h2 style="color: #0f172a;">Welcome to the SlimBar Early Access Beta! ⚡</h2>
        <p>You have been approved for early access. SlimBar gives you the cleanest, most unobtrusive floating dock in your browser.</p>
        <div style="margin: 24px 0; padding: 18px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0;">
          <h4 style="margin: 0 0 10px 0;">Installation Instructions:</h4>
          <ol style="margin: 0; padding-left: 20px;">
            <li>Download the beta zip build from: <a href="${betaLink}" style="color: #2563eb; font-weight: 600;">${betaLink}</a></li>
            <li>Unzip the archive onto your computer.</li>
            <li>Navigate to <code>chrome://extensions</code> in Chrome and toggle <strong>Developer mode</strong> on.</li>
            <li>Click <strong>Load unpacked</strong> and select the unzipped extension directory.</li>
            <li>Pin SlimBar to your toolbar and enjoy!</li>
          </ol>
        </div>
        <p>If you encounter any bugs or have feedback, simply reply to this email.</p>
        <p style="margin-top: 24px; color: #64748b;">— The SlimBar Team</p>
      </div>
    `;

    if (isDummy) {
      console.log(`--------------------------------------------------------------------------------`);
      console.log(`📧 [DRY-RUN EMAIL PREVIEW]`);
      console.log(`   To:       ${email}`);
      console.log(`   From:     ${fromEmail}`);
      console.log(`   Subject:  ${subject}`);
      console.log(`   Link:     ${betaLink}`);
      console.log(`   Status:   Simulated delivery successful`);
      console.log(`--------------------------------------------------------------------------------`);
    } else {
      try {
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [email],
            subject,
            html: bodyHtml,
          }),
        });

        if (!response.ok) {
          const errBody = await response.text();
          console.error(`❌ Failed to send email to ${email}: HTTP ${response.status} - ${errBody}`);
          continue;
        }
        console.log(`✅ Sent invitation email to ${email}`);
      } catch (err: any) {
        console.error(`❌ Network error sending email to ${email}: ${err.message}`);
        continue;
      }
    }

    const now = Date.now();
    runD1Query(`UPDATE waitlist SET invited_at = ${now} WHERE email = '${escapeSql(email)}';`, isRemote);
    successCount++;
  }

  console.log(`\n🎉 Completed: ${successCount} user(s) marked as invited.\n`);
}

function printHelp() {
  console.log(`
SlimBar Waitlist CLI

Usage:
  pnpm exec tsx scripts/waitlist.ts <command> [options]

Commands:
  list [pending|approved|rejected|all]  List waitlist entries in a table
  approve <email...>                    Approve one or more emails
  approve --first <N>                   Approve the first N pending entries
  reject <email...>                     Reject one or more emails
  export                                Export approved emails to waitlist.csv
  invite                                Send beta invitation email to approved users

Options:
  --remote                              Operate against remote Cloudflare D1 database (requires confirmation)
  --help                                Show this help message
`);
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const isRemote = rawArgs.includes('--remote');
  const args = rawArgs.filter((a) => a !== '--remote');

  const command = args[0]?.toLowerCase();
  const commandArgs = args.slice(1);

  if (!command || command === '--help' || command === '-h' || command === 'help') {
    printHelp();
    return;
  }

  try {
    switch (command) {
      case 'list':
        await handleList(commandArgs, isRemote);
        break;
      case 'approve':
        await handleApprove(commandArgs, isRemote);
        break;
      case 'reject':
        await handleReject(commandArgs, isRemote);
        break;
      case 'export':
        await handleExport(commandArgs, isRemote);
        break;
      case 'invite':
        await handleInvite(commandArgs, isRemote);
        break;
      default:
        console.error(`Unknown command: '${command}'`);
        printHelp();
        process.exit(1);
    }
  } catch (err: any) {
    console.error(`\n❌ Error: ${err.message}\n`);
    process.exit(1);
  }
}

if (process.argv[1] && process.argv[1].endsWith('waitlist.ts')) {
  main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
  });
}
