<?php

use Drupal\node\Entity\Node;

$data = json_decode($extra[0], TRUE, 512, JSON_THROW_ON_ERROR);
$users = \Drupal::entityTypeManager()->getStorage('user');
$categories = \Drupal::entityTypeManager()->getStorage('taxonomy_term')
  ->loadByProperties(['vid' => 'moj_categories', 'name' => $data['category']]);
$category = reset($categories);
if (!$category) {
  throw new InvalidArgumentException("Fixture category not found: " . $data['category']);
}
$termStorage = \Drupal::entityTypeManager()->getStorage('taxonomy_term');
$findOrCreateTerm = function (string $vocabulary, string $name) use ($termStorage) {
  $terms = $termStorage->loadByProperties(['vid' => $vocabulary, 'name' => $name]);
  if ($terms) {
    return reset($terms);
  }
  $term = \Drupal\taxonomy\Entity\Term::create(['vid' => $vocabulary, 'name' => $name]);
  $term->save();
  return $term;
};
$nodes = [];

foreach ($data['nodes'] as $item) {
  $accounts = $users->loadByProperties(['name' => $item['author']]);
  $account = reset($accounts);
  if (!$account) {
    throw new InvalidArgumentException("Fixture author not found: " . $item['author']);
  }

  $nodeValues = [
    'type' => $item['type'],
    'title' => $item['title'],
    'uid' => $account->id(),
    'langcode' => $item['language'],
    'status' => $item['published'] ? 1 : 0,
    'moderation_state' => $item['moderation_state'] ?? ($item['published'] ? 'published' : 'draft'),
  ];
  if (!empty($item['category'])) {
    $nodeCategory = $findOrCreateTerm('moj_categories', $item['category']);
  } else {
    $nodeCategory = $category;
  }
  $nodeValues['field_moj_top_level_categories'] = [['target_id' => $nodeCategory->id()]];
  if (!empty($item['series'])) {
    $series = $findOrCreateTerm('series', $item['series']);
    $nodeValues['field_moj_series'] = [['target_id' => $series->id()]];
  }
  if (!empty($item['topic'])) {
    $topic = $findOrCreateTerm('topics', $item['topic']);
    $nodeValues['field_topics'] = [['target_id' => $topic->id()]];
  }
  if (!empty($item['prison'])) {
    $prison = $findOrCreateTerm('prisons', $item['prison']);
    $nodeValues['field_prisons'] = [['target_id' => $prison->id()]];
  }
  $node = Node::create($nodeValues);
  $node->save();
  $nodes[$item['key']] = (int) $node->id();
}

print(json_encode($nodes, JSON_THROW_ON_ERROR));
