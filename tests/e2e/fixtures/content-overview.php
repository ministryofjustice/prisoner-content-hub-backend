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
$nodes = [];

foreach ($data['nodes'] as $item) {
  $accounts = $users->loadByProperties(['name' => $item['author']]);
  $account = reset($accounts);
  if (!$account) {
    throw new InvalidArgumentException("Fixture author not found: " . $item['author']);
  }

  $node = Node::create([
    'type' => $item['type'],
    'title' => $item['title'],
    'uid' => $account->id(),
    'langcode' => $item['language'],
    'status' => $item['published'] ? 1 : 0,
    'moderation_state' => $item['published'] ? 'published' : 'draft',
    'field_moj_top_level_categories' => [['target_id' => $category->id()]],
  ]);
  $node->save();
  $nodes[$item['key']] = (int) $node->id();
}

print(json_encode($nodes, JSON_THROW_ON_ERROR));
