<?php

use Drupal\node\Entity\Node;
use Drupal\taxonomy\Entity\Term;
use Drupal\user\Entity\Role;

$action = $extra[0] ?? '';
$payload = json_decode($extra[1] ?? '{}', TRUE, 512, JSON_THROW_ON_ERROR);

if ($action === 'grant-anonymous-access') {
  $role = Role::load('anonymous');
  $permission = 'view entity without prison context';
  $hadPermission = $role->hasPermission($permission);
  if (!$hadPermission) {
    $role->grantPermission($permission);
    $role->save();
  }
  print(json_encode(['hadPermission' => $hadPermission], JSON_THROW_ON_ERROR));
  return;
}

if ($action === 'restore-anonymous-access') {
  if (empty($payload['hadPermission'])) {
    $role = Role::load('anonymous');
    $role->revokePermission('view entity without prison context');
    $role->save();
  }
  print('ok');
  return;
}

$termStorage = \Drupal::entityTypeManager()->getStorage('taxonomy_term');
$nodeStorage = \Drupal::entityTypeManager()->getStorage('node');

if ($action === 'create') {
  $result = [
    'nodeIds' => [],
    'termIds' => [],
    'seriesIds' => [],
    'categories' => [],
    'series' => [],
    'nodes' => [],
  ];
  $categories = [];
  foreach ($payload['categories'] ?? [] as $key => $name) {
    $term = Term::create(['vid' => 'moj_categories', 'name' => $name]);
    $term->save();
    $categories[$key] = $term;
    $result['termIds'][] = (int) $term->id();
    $result['categories'][$key] = ['id' => (int) $term->id(), 'uuid' => $term->uuid()];
  }

  $seriesTerms = [];
  foreach ($payload['series'] ?? [] as $seriesData) {
    $values = ['vid' => 'series', 'name' => $seriesData['name']];
    if (!empty($seriesData['sortBy'])) {
      $values['field_sort_by'] = $seriesData['sortBy'];
    }
    if (!empty($seriesData['categoryKey'])) {
      $values['field_category'] = [['target_id' => (int) $categories[$seriesData['categoryKey']]->id()]];
    }
    $term = Term::create($values);
    $term->save();
    $seriesTerms[$seriesData['key']] = $term;
    $result['termIds'][] = (int) $term->id();
    $result['seriesIds'][] = (int) $term->id();
    $result['series'][$seriesData['key']] = ['id' => (int) $term->id(), 'uuid' => $term->uuid()];
  }

  foreach ($payload['nodes'] ?? [] as $nodeData) {
    $node = Node::create([
      'type' => $nodeData['contentType'] ?? 'page',
      'title' => $nodeData['title'],
      'uid' => 1,
      'status' => 1,
    ]);
    if ($node->hasField('moderation_state')) {
      $node->set('moderation_state', 'published');
    }
    if (isset($nodeData['publishedAt']) && $node->hasField('published_at')) {
      $node->set('published_at', (int) $nodeData['publishedAt']);
    }
    if (isset($nodeData['categoryKey']) && $node->hasField('field_moj_top_level_categories')) {
      $node->set('field_moj_top_level_categories', [['target_id' => (int) $categories[$nodeData['categoryKey']]->id()]]);
    }
    if (isset($nodeData['seriesKey']) && $node->hasField('field_moj_series')) {
      $node->set('field_moj_series', [['target_id' => (int) $seriesTerms[$nodeData['seriesKey']]->id()]]);
    }
    if (isset($nodeData['season']) && $node->hasField('field_moj_season')) {
      $node->set('field_moj_season', (int) $nodeData['season']);
    }
    if (isset($nodeData['episode']) && $node->hasField('field_moj_episode')) {
      $node->set('field_moj_episode', (int) $nodeData['episode']);
    }
    if (isset($nodeData['releaseDate']) && $node->hasField('field_release_date')) {
      $node->set('field_release_date', $nodeData['releaseDate']);
    }
    if (isset($nodeData['prioritised']) && $node->hasField('field_prioritise_on_recently_add')) {
      $node->set('field_prioritise_on_recently_add', (bool) $nodeData['prioritised']);
    }
    if ($node->hasField('field_summary')) {
      $node->set('field_summary', [['value' => 'Playwright API fixture']]);
    }
    if ($node->hasField('body')) {
      $node->set('body', [['value' => 'Playwright API fixture body', 'format' => 'basic_html']]);
    }
    $node->save();
    $result['nodeIds'][] = (int) $node->id();
    $result['nodes'][$nodeData['key']] = ['id' => (int) $node->id(), 'uuid' => $node->uuid()];
  }

  print(json_encode($result, JSON_THROW_ON_ERROR));
  return;
}

if ($action === 'cleanup') {
  foreach ($nodeStorage->loadMultiple(array_map('intval', $payload['nodeIds'] ?? [])) as $node) {
    $node->delete();
  }
  foreach ($termStorage->loadMultiple(array_map('intval', $payload['termIds'] ?? [])) as $term) {
    $term->delete();
  }
  print('ok');
  return;
}

throw new InvalidArgumentException("Unknown API fixture action '$action'.");
