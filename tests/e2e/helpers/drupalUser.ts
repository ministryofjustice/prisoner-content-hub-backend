/// <reference types="node" />

import { execSync } from 'child_process';
import { randomUUID } from 'crypto';
import { episodeSortedSeries, releaseDateSortedSeries } from '../fixtures/seriesFixtures';

export interface TemporaryUser {
  username: string;
  password: string;
}

export type DrupalRoleInput = string | string[];

let taxonomySeededForSession = false;
const defaultCategoryTerm = process.env.PLAYWRIGHT_E2E_CATEGORY_TERM ?? 'Animated shorts';
const defaultSeriesTerm = process.env.PLAYWRIGHT_E2E_SERIES_TERM ?? defaultCategoryTerm;
const defaultTopicTerm = process.env.PLAYWRIGHT_E2E_TOPIC_TERM ?? 'Appeals';
const defaultPrisonOwnerTerm = process.env.PLAYWRIGHT_E2E_PRISON_OWNER_TERM ?? 'Bedford';
const defaultSeedNodeTitle = process.env.PLAYWRIGHT_E2E_SEED_NODE_TITLE ?? defaultCategoryTerm;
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

  const phpEval = [
    `$map = ["moj_categories" => ${phpSingleQuoted(defaultCategoryTerm)}, "series" => ${phpSingleQuoted(defaultSeriesTerm)}];`,
    '$storage = \\Drupal::entityTypeManager()->getStorage("taxonomy_term");',
    `$prisonHierarchy = ${phpSingleQuoted(JSON.stringify(defaultPrisonGroups))};`,
    '$prisonTermsByName = [];',
    '$seedPrisonTerm = function (string $name, int $parentTid = 0) use ($storage, &$prisonTermsByName): int {',
    '  $existing = $storage->loadByProperties(["vid" => "prisons", "name" => $name]);',
    '  if (empty($existing)) {',
    '    $term = \\Drupal\\taxonomy\\Entity\\Term::create([',
    '      "vid" => "prisons",',
    '      "name" => $name,',
    '      "parent" => [["target_id" => $parentTid]],',
    '    ]);',
    '    $term->save();',
    '    $prisonTermsByName[$name] = (int) $term->id();',
    '    return (int) $term->id();',
    '  }',
    '',
    '  $term = reset($existing);',
    '  if ($term->hasField("parent")) {',
    '    $currentParentIds = array_map(static fn ($item) => (int) $item->target_id, iterator_to_array($term->get("parent")));',
    '    if (!in_array($parentTid, $currentParentIds, true)) {',
    '      $term->set("parent", [["target_id" => $parentTid]]);',
    '      $term->save();',
    '    }',
    '  }',
    '  $prisonTermsByName[$name] = (int) $term->id();',
    '  return (int) $term->id();',
    '};',
    '$adultMaleTid = $seedPrisonTerm("Adult male", 0);',
    '$femaleTid = $seedPrisonTerm("Female", 0);',
    '$youthMaleTid = $seedPrisonTerm("Youth male", 0);',
    'foreach ($prisonHierarchy as $group) {',
    '  $parentTid = 0;',
    '  if ($group["name"] === "Adult male") {',
    '    $parentTid = $adultMaleTid;',
    '  }',
    '  elseif ($group["name"] === "Female") {',
    '    $parentTid = $femaleTid;',
    '  }',
    '  elseif ($group["name"] === "Youth male") {',
    '    $parentTid = $youthMaleTid;',
    '  }',
    '  foreach ($group["children"] as $prisonName) {',
    '    $seedPrisonTerm($prisonName, $parentTid);',
    '  }',
    '}',
    '$termIds = [];',
    '$categoryParents = $storage->loadByProperties(["vid" => "moj_categories", "name" => "Playwright E2E parent category"]);',
    '$categoryParent = $categoryParents ? reset($categoryParents) : \\Drupal\\taxonomy\\Entity\\Term::create(["vid" => "moj_categories", "name" => "Playwright E2E parent category"]);',
    'if ($categoryParent->isNew()) {',
    '  $categoryParent->save();',
    '}',
    'foreach ($map as $vid => $name) {',
    '  $existing = $storage->loadByProperties(["vid" => $vid, "name" => $name]);',
    '  if (empty($existing)) {',
    '    $term = \\Drupal\\taxonomy\\Entity\\Term::create(["vid" => $vid, "name" => $name]);',
    '    if ($vid === "moj_categories") {',
    '      $term->set("parent", [["target_id" => $categoryParent->id()]]);',
    '    }',
    '    if ($vid === "series" && !empty($adultMaleTid) && $term->hasField("field_prisons")) {',
    '      $term->set("field_prisons", [["target_id" => $adultMaleTid]]);',
    '    }',
    '    $term->save();',
    '    $termIds[$vid] = (int) $term->id();',
    '  }',
    '  else {',
    '    $existingTerm = reset($existing);',
    '    if ($vid === "moj_categories") {',
    '      $changed = FALSE;',
    '      if ((int) ($existingTerm->get("parent")->target_id ?? 0) === 0) {',
    '        $existingTerm->set("parent", [["target_id" => $categoryParent->id()]]);',
    '        $changed = TRUE;',
    '      }',
    '      if ($existingTerm->hasField("field_prisons") && !$existingTerm->get("field_prisons")->isEmpty()) {',
    '        $existingTerm->set("field_prisons", []);',
    '        $changed = TRUE;',
    '      }',
    '      if ($changed) {',
    '        $existingTerm->save();',
    '      }',
    '    }',
    '    elseif ($vid === "series" && !empty($adultMaleTid) && $existingTerm->hasField("field_prisons") && $existingTerm->get("field_prisons")->isEmpty()) {',
    '      $existingTerm->set("field_prisons", [["target_id" => $adultMaleTid]]);',
    '      $existingTerm->save();',
    '    }',
    '    $termIds[$vid] = (int) $existingTerm->id();',
    '  }',
    '}',
    `$seedPrisonTerm(${phpSingleQuoted(defaultPrisonOwnerTerm)}, $adultMaleTid);`,
    `$topicName = ${phpSingleQuoted(defaultTopicTerm)};`,
    'if (empty($storage->loadByProperties(["vid" => "topics", "name" => $topicName]))) {',
    '  \\Drupal\\taxonomy\\Entity\\Term::create(["vid" => "topics", "name" => $topicName])->save();',
    '}',
    `$seedTitle = ${phpSingleQuoted(defaultSeedNodeTitle)};`,
    '$nodeStorage = \\Drupal::entityTypeManager()->getStorage("node");',
    '$existingNodes = $nodeStorage->loadByProperties(["type" => "page", "title" => $seedTitle]);',
    'if (!empty($termIds["moj_categories"]) && !empty($termIds["series"])) {',
    '  if (empty($existingNodes)) {',
    '    $node = \\Drupal\\node\\Entity\\Node::create([',
    '      "type" => "page",',
    '      "title" => $seedTitle,',
    '      "status" => 1,',
    '      "uid" => 1,',
    '      "field_summary" => [["value" => "Playwright seed summary"]],',
    '      "body" => [["value" => "Playwright seed body", "format" => "basic_html"]],',
    '      "field_moj_top_level_categories" => [["target_id" => $termIds["moj_categories"]]],',
    '      "field_moj_series" => [["target_id" => $termIds["series"]]],',
    '    ]);',
    '    if (!empty($adultMaleTid) && $node->hasField("field_prisons")) {',
    '      $node->set("field_prisons", [["target_id" => $adultMaleTid]]);',
    '    }',
    '    $node->save();',
    '  }',
    '  else {',
    '    $existingNode = reset($existingNodes);',
    '    $existingNode->set("status", 1);',
    '    $existingNode->set("field_moj_top_level_categories", [["target_id" => $termIds["moj_categories"]]]);',
    '    $existingNode->set("field_moj_series", [["target_id" => $termIds["series"]]]);',
    '    if (!empty($adultMaleTid) && $existingNode->hasField("field_prisons") && $existingNode->get("field_prisons")->isEmpty()) {',
    '      $existingNode->set("field_prisons", [["target_id" => $adultMaleTid]]);',
    '    }',
    '    $existingNode->save();',
    '  }',
    '}',
    '$seedSortedSeries = function (string $name, string $sortBy, int $categoryTid) use ($storage, $nodeStorage, $termIds, $adultMaleTid): void {',
    '  $found = $storage->loadByProperties(["vid" => "series", "name" => $name]);',
    '  $series = $found ? reset($found) : \\Drupal\\taxonomy\\Entity\\Term::create(["vid" => "series", "name" => $name]);',
    '  $series->set("field_sort_by", $sortBy);',
    '  $series->set("field_category", [["target_id" => $categoryTid]]);',
    '  if ($series->hasField("field_prisons")) {',
    '    $series->set("field_prisons", [["target_id" => $adultMaleTid]]);',
    '  }',
    '  $series->save();',
    '  $title = "Playwright seed " . $name;',
    '  if (empty($nodeStorage->loadByProperties(["type" => "page", "title" => $title]))) {',
    '    $node = \\Drupal\\node\\Entity\\Node::create([',
    '      "type" => "page",',
    '      "title" => $title,',
    '      "status" => 1,',
    '      "uid" => 1,',
    '      "field_summary" => [["value" => "Playwright seed summary"]],',
    '      "body" => [["value" => "Playwright seed body", "format" => "basic_html"]],',
    '      "field_moj_top_level_categories" => [["target_id" => $termIds["moj_categories"]]],',
    '      "field_moj_series" => [["target_id" => $series->id()]],',
    '    ]);',
    '    if ($node->hasField("field_prisons")) {',
    '      $node->set("field_prisons", [["target_id" => $adultMaleTid]]);',
    '    }',
    '    $node->save();',
    '  }',
    '};',
    `$seedSortedSeries(${phpSingleQuoted(episodeSortedSeries)}, "season_and_episode_asc", (int) $termIds["moj_categories"]);`,
    `$seedSortedSeries(${phpSingleQuoted(releaseDateSortedSeries)}, "release_date_desc", (int) $categoryParent->id());`,
    'print("ok");',
  ].join(' ');

  runDrushWithRetry(['php:eval', phpEval]);
  taxonomySeededForSession = true;
}
