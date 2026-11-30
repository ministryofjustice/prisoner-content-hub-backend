/// <reference types="node" />

import { execSync } from 'child_process';
import { randomUUID } from 'crypto';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { defaultSeriesTerm, episodeSortedSeries, releaseDateSortedSeries } from '../fixtures/seriesFixtures';

export interface TemporaryUser {
  username: string;
  password: string;
}

export type DrupalRoleInput = string | string[];

let taxonomySeededForSession = false;
const defaultCategoryTerm = process.env.PLAYWRIGHT_E2E_CATEGORY_TERM ?? 'Animated shorts';
const defaultTopicTerm = process.env.PLAYWRIGHT_E2E_TOPIC_TERM ?? 'Appeals';
const defaultPrisonOwnerTerm = process.env.PLAYWRIGHT_E2E_PRISON_OWNER_TERM ?? 'Bedford';
const defaultSeedNodeTitle = process.env.PLAYWRIGHT_E2E_SEED_NODE_TITLE ?? `Playwright E2E seed: ${defaultCategoryTerm} / ${defaultSeriesTerm}`;
const defaultPrisonGroups = [
  {
    name: 'Adult male',
    children: [
      'Bedford',
      'Berwyn',
      'Bristol',
      'Bullingdon',
      'Cardiff',
      'Chelmsford',
      'Cookham Wood',
      'Erlestoke',
      'Garth',
      'Lindholme',
      'Ranby',
      'Stoke Heath',
      'Swaleside',
      'The Mount',
      'The Studio',
      'Wayland',
      'Woodhill',
    ],
  },
  {
    name: 'Female',
    children: [
      'New Hall',
      'Styal',
    ],
  },
  {
    name: 'Youth male',
    children: [
      'Feltham A',
      'Feltham B',
      'Werrington',
      'Wetherby',
    ],
  },
] as const;

const drushCommand = process.env.PLAYWRIGHT_DRUSH_COMMAND ?? 'docker-compose exec -T drupal drush';

const roleLabelByRoleId: Record<string, string> = {
  moj_local_content_manager: 'Local-Content-Manager',
  local_administrator: 'Local-Administrator',
  administrator: 'Administrator',
  comms_live_service_hq: 'Comms-Live-Service-HQ',
  translator: 'Translator',
  approved_publisher: 'Approved-Publisher',
};

function quote(value: string): string {
  return `'${value.replace(/'/g, `'"'"'`)}'`;
}

function phpSingleQuoted(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function runDrush(args: string[]): string {
  const command = `${drushCommand} ${args.map(quote).join(' ')}`;
  return execSync(command, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

export function runDrushPhpScript(scriptName: string, args: string[]): string {
  const scriptPath = resolve(__dirname, '../fixtures', scriptName);
  const script = readFileSync(scriptPath, 'utf8').replace(/^<\?php\s*/, '');
  const command = `${drushCommand} ${['php:script', '-', '--', ...args].map(quote).join(' ')}`;
  return execSync(command, {
    encoding: 'utf8',
    input: script,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function roleLabel(role: string): string {
  const mapped = roleLabelByRoleId[role];
  if (mapped) {
    return mapped;
  }

  const roleSlug = role
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return roleSlug.slice(0, 16) || 'user';
}

function isDeadlockError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return /SQLSTATE\[40001\]|Deadlock found when trying to get lock|Serialization failure/i.test(error.message);
}

function runDrushWithRetry(args: string[], retries = 3): string {
  let attempts = 0;
  while (attempts < retries) {
    try {
      return runDrush(args);
    } catch (error) {
      attempts += 1;
      if (!isDeadlockError(error) || attempts >= retries) {
        throw error;
      }
    }
  }

  throw new Error('Unreachable retry state while running drush command.');
}

export function canManageDrupalUsersFromTests(): boolean {
  try {
    runDrush(['--version']);
    return true;
  } catch {
    return false;
  }
}

function normalizeRoles(roles: DrupalRoleInput): string[] {
  const values = Array.isArray(roles) ? roles : [roles];
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

export function createTemporaryDrupalUser(roles: DrupalRoleInput = 'moj_local_content_manager'): TemporaryUser {
  const normalizedRoles = normalizeRoles(roles);
  if (normalizedRoles.length === 0) {
    throw new Error('At least one role is required to create a temporary Drupal user.');
  }

  const primaryRole = normalizedRoles[0];
  const suffix = randomUUID().slice(0, 8);
  const username = `${roleLabel(primaryRole)}-${suffix}`;
  const password = `${suffix}-A1!`;
  const email = `${username}@example.test`;

  runDrushWithRetry(['user:create', username, `--mail=${email}`, `--password=${password}`]);
  for (const role of normalizedRoles) {
    runDrushWithRetry(['user:role:add', role, username]);
  }

  return { username, password };
}

export function deleteTemporaryDrupalUser(username: string): void {
  runDrush(['user:cancel', username, '--delete-content', '--yes']);
}

export function describeTermsByName(name: string): string {
  const phpEval = [
    `$terms = \\Drupal::entityTypeManager()->getStorage("taxonomy_term")->loadByProperties(["name" => ${phpSingleQuoted(name)}]);`,
    '$out = [];',
    'foreach ($terms as $t) {',
    '  $out[] = ["id" => $t->id(), "vid" => $t->bundle(), "status" => $t->isPublished(), "lang" => $t->language()->getId(), "parents" => array_column($t->get("parent")->getValue(), "target_id")];',
    '}',
    'print(json_encode($out));',
  ].join(' ');

  try {
    return runDrush(['php:eval', phpEval]).trim();
  } catch (error) {
    return `unavailable: ${error instanceof Error ? error.message.slice(0, 200) : String(error)}`;
  }
}

export function ensureE2ETaxonomyTerms(): void {
  if (taxonomySeededForSession) {
    return;
  }

  const fixtures = {
    category: defaultCategoryTerm,
    series: defaultSeriesTerm,
    topic: defaultTopicTerm,
    prisonOwner: defaultPrisonOwnerTerm,
    seedTitle: defaultSeedNodeTitle,
    episodeSeries: episodeSortedSeries,
    releaseDateSeries: releaseDateSortedSeries,
    prisonGroups: defaultPrisonGroups,
  };
  runDrushPhpScript('seed-taxonomy.php', [JSON.stringify(fixtures)]);
  taxonomySeededForSession = true;
}
