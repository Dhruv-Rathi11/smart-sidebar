#!/usr/bin/env node
/* global process, console, Buffer */
/**
 * Manage the dev-only manifest `"key"` field and validate the MV3 manifest.json.
 *
 * Usage:
 *   node scripts/manifest-key.mjs --inject-key [--validate]
 *   node scripts/manifest-key.mjs --remove-key [--validate-prod]
 *   node scripts/manifest-key.mjs --validate | --validate-prod
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const EXT_DIR = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(EXT_DIR, '.output', 'chrome-mv3', 'manifest.json');
const KEY_PEM_PATH = path.join(EXT_DIR, 'key.pem');

const args = new Set(process.argv.slice(2));

const ALLOWED_MV3_TOP_LEVEL_KEYS = new Set([
  'manifest_version',
  'name',
  'version',
  'description',
  'icons',
  'action',
  'author',
  'background',
  'chrome_settings_overrides',
  'chrome_url_overrides',
  'commands',
  'content_scripts',
  'content_security_policy',
  'cross_origin_embedder_policy',
  'cross_origin_opener_policy',
  'declarative_net_request',
  'default_locale',
  'devtools_page',
  'export',
  'externally_connectable',
  'file_browser_handlers',
  'file_system_provider_capabilities',
  'homepage_url',
  'host_permissions',
  'import',
  'incognito',
  'input_components',
  'key',
  'minimum_chrome_version',
  'oauth2',
  'offline_enabled',
  'omnibox',
  'optional_host_permissions',
  'optional_permissions',
  'options_page',
  'options_ui',
  'permissions',
  'requirements',
  'sandbox',
  'short_name',
  'side_panel',
  'storage',
  'tts_engine',
  'update_url',
  'version_name',
  'web_accessible_resources',
]);

const DEPRECATED_MV2_KEYS = [
  'browser_action',
  'page_action',
  'background_page',
  'applications',
];

function computeExtensionIdFromDer(derBuffer) {
  const hash = crypto.createHash('sha256').update(derBuffer).digest();
  let id = '';
  for (let i = 0; i < 16; i++) {
    const byte = hash[i];
    id += String.fromCharCode(97 + ((byte >> 4) & 0xf));
    id += String.fromCharCode(97 + (byte & 0xf));
  }
  return id;
}

function getBase64PublicKey() {
  if (process.env.EXTENSION_KEY && process.env.EXTENSION_KEY.trim()) {
    const clean = process.env.EXTENSION_KEY.trim();
    const der = Buffer.from(clean, 'base64');
    return { key: clean, extensionId: computeExtensionIdFromDer(der) };
  }
  if (fs.existsSync(KEY_PEM_PATH)) {
    const pem = fs.readFileSync(KEY_PEM_PATH, 'utf8');
    const pubKey = crypto.createPublicKey(pem);
    const der = Buffer.from(pubKey.export({ type: 'spki', format: 'der' }));
    return { key: der.toString('base64'), extensionId: computeExtensionIdFromDer(der) };
  }
  return null;
}

function readManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error(`[manifest] Error: manifest not found at ${MANIFEST_PATH}. Run build first.`);
    process.exit(1);
  }
  const raw = fs.readFileSync(MANIFEST_PATH, 'utf8');
  return JSON.parse(raw);
}

function writeManifest(manifest) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

function validateManifest(manifest, isProd) {
  const errors = [];

  if (manifest.manifest_version !== 3) {
    errors.push(`manifest_version must be 3 (got ${manifest.manifest_version})`);
  }

  for (const key of Object.keys(manifest)) {
    if (!ALLOWED_MV3_TOP_LEVEL_KEYS.has(key)) {
      errors.push(`Unknown or unsupported MV3 manifest key: "${key}"`);
    }
    if (DEPRECATED_MV2_KEYS.includes(key)) {
      errors.push(`Deprecated MV2 key found: "${key}"`);
    }
  }

  if (typeof manifest.content_security_policy === 'string') {
    errors.push('MV2 string content_security_policy is deprecated in MV3; use an object.');
  }
  if (manifest.background) {
    if ('scripts' in manifest.background || 'persistent' in manifest.background) {
      errors.push('MV2 background.scripts / background.persistent are invalid in MV3.');
    }
    if (typeof manifest.background.service_worker !== 'string') {
      errors.push('background.service_worker must be a string.');
    }
  }

  if (manifest.optional_host_permissions?.length) {
    errors.push(
      `optional_host_permissions should be empty/omitted (found: ${manifest.optional_host_permissions.join(', ')})`
    );
  }

  const perms = Array.isArray(manifest.permissions) ? manifest.permissions : [];
  if (perms.includes('tabs')) {
    errors.push('Redundant "tabs" permission must not be present.');
  }
  if (perms.includes('scripting')) {
    errors.push('Unused "scripting" permission must not be present.');
  }

  if (!manifest.commands?.['pomodoro-toggle']?.suggested_key?.default) {
    errors.push('Command "pomodoro-toggle" must define a suggested_key.default.');
  }

  if (isProd && 'key' in manifest) {
    errors.push('Production/Web Store manifest must NOT include the "key" field.');
  }

  if (errors.length > 0) {
    console.error('[manifest] Validation failed:');
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(`[manifest] Valid MV3 manifest (${isProd ? 'production' : 'development'}) at ${MANIFEST_PATH}`);
}

const manifest = readManifest();

if (args.has('--inject-key')) {
  const keyInfo = getBase64PublicKey();
  if (!keyInfo) {
    console.warn(
      `[manifest] Warning: Neither EXTENSION_KEY env var nor ${KEY_PEM_PATH} found. Skipping dev "key" injection (see SETUP.md).`
    );
  } else {
    manifest.key = keyInfo.key;
    writeManifest(manifest);
    console.log(`[manifest] Injected dev "key". Stable Extension ID: ${keyInfo.extensionId}`);
  }
}

if (args.has('--remove-key')) {
  if ('key' in manifest) {
    delete manifest.key;
    writeManifest(manifest);
    console.log('[manifest] Removed "key" field for production/Web Store build.');
  } else {
    console.log('[manifest] Production manifest already clean (no "key" field).');
  }
}

if (args.has('--validate-prod')) {
  validateManifest(manifest, true);
} else if (args.has('--validate')) {
  validateManifest(manifest, false);
}
