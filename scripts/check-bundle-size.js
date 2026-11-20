#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_GZIPPED_BYTES = 60 * 1024; // 60 KB budget
const targetFile = path.resolve(__dirname, '../apps/extension/.output/chrome-mv3/content-scripts/content.js');

console.log('=== SlimBar Content Script Bundle Size Check ===');

if (!fs.existsSync(targetFile)) {
  console.error(`❌ Target bundle not found: ${targetFile}`);
  console.error('Please run "pnpm build" or "pnpm --filter @slimbar/extension build" before checking bundle size.');
  process.exit(1);
}

const content = fs.readFileSync(targetFile);
const gzipped = zlib.gzipSync(content, { level: 9 });

const rawBytes = content.length;
const gzBytes = gzipped.length;
const rawKb = (rawBytes / 1024).toFixed(2);
const gzKb = (gzBytes / 1024).toFixed(2);
const maxKb = (MAX_GZIPPED_BYTES / 1024).toFixed(2);

console.log(`File:         ${path.relative(process.cwd(), targetFile)}`);
console.log(`Uncompressed: ${rawKb} KB (${rawBytes.toLocaleString()} bytes)`);
console.log(`Gzipped:      ${gzKb} KB (${gzBytes.toLocaleString()} bytes)`);
console.log(`Budget Limit: ${maxKb} KB (${MAX_GZIPPED_BYTES.toLocaleString()} bytes)`);

if (gzBytes > MAX_GZIPPED_BYTES) {
  const overage = (gzBytes - MAX_GZIPPED_BYTES) / 1024;
  console.error(`\n❌ BUDGET EXCEEDED: Content script is ${gzKb} KB gzipped (+${overage.toFixed(2)} KB over ${maxKb} KB limit).`);
  process.exit(1);
}

const remaining = (MAX_GZIPPED_BYTES - gzBytes) / 1024;
console.log(`\n✅ BUDGET PASS: Content script is ${gzKb} KB gzipped (${remaining.toFixed(2)} KB under ${maxKb} KB limit).`);
process.exit(0);

