<?php

use Drupal\node\Entity\Node;
use Drupal\taxonomy\Entity\Term;

$fixtureData = json_decode($extra[0] ?? '', TRUE, 512, JSON_THROW_ON_ERROR);
if (!is_array($fixtureData)) {
  throw new InvalidArgumentException('Expected taxonomy fixture data as a JSON object.');
}

$termStorage = \Drupal::entityTypeManager()->getStorage('taxonomy_term');
$nodeStorage = \Drupal::entityTypeManager()->getStorage('node');

$findOrCreateTerm = function (string $vocabulary, string $name, array $values = []) use ($termStorage): Term {
  $terms = $termStorage->loadByProperties(['vid' => $vocabulary, 'name' => $name]);
  if ($terms) {
    return reset($terms);
  }

  $term = Term::create(['vid' => $vocabulary, 'name' => $name] + $values);
  $term->save();
  return $term;
};

$seedPrison = function (string $name, int $parentId = 0) use ($findOrCreateTerm): int {
  $term = $findOrCreateTerm('prisons', $name, ['parent' => [['target_id' => $parentId]]]);
  return (int) $term->id();
};

$prisonParents = [];
foreach ($fixtureData['prisonGroups'] as $group) {
  $parentId = $seedPrison($group['name']);
  $prisonParents[$group['name']] = $parentId;
  foreach ($group['children'] as $name) {
    $seedPrison($name, $parentId);
  }
}
$adultMaleId = $prisonParents['Adult male'];
$seedPrison($fixtureData['prisonOwner'], $adultMaleId);

$parentCategory = $findOrCreateTerm('moj_categories', 'Playwright E2E parent category');
$category = $findOrCreateTerm('moj_categories', $fixtureData['category'], [
  'parent' => [['target_id' => $parentCategory->id()]],
]);
if ((int) ($category->get('parent')->target_id ?? 0) === 0) {
  throw new RuntimeException("Category '{$fixtureData['category']}' has no parent; existing terms are not modified.");
}

$series = $findOrCreateTerm('series', $fixtureData['series'], [
  'field_prisons' => [['target_id' => $adultMaleId]],
]);
$findOrCreateTerm('topics', $fixtureData['topic']);

$seedPage = function (string $title, int $seriesId) use ($nodeStorage, $category, $adultMaleId): void {
  $nodes = $nodeStorage->loadByProperties(['type' => 'page', 'title' => $title]);
  if ($nodes) {
    $node = reset($nodes);
    if (!$node->isPublished()
      || (int) $node->get('field_moj_series')->target_id !== $seriesId
      || (int) $node->get('field_moj_top_level_categories')->target_id !== (int) $category->id()) {
      throw new RuntimeException("Page '$title' does not match the test fixture; existing content is not modified.");
    }
    return;
  }

  $node = Node::create([
    'type' => 'page',
    'title' => $title,
    'status' => 1,
    'uid' => 1,
    'field_summary' => [['value' => 'Playwright seed summary']],
    'body' => [['value' => 'Playwright seed body', 'format' => 'basic_html']],
    'field_moj_top_level_categories' => [['target_id' => $category->id()]],
    'field_moj_series' => [['target_id' => $seriesId]],
  ]);
  if ($node->hasField('field_prisons')) {
    $node->set('field_prisons', [['target_id' => $adultMaleId]]);
  }
  $node->save();
};

$seedPage($fixtureData['seedTitle'], (int) $series->id());

$seedSortedSeries = function (string $name, string $sortBy, int $categoryId) use ($findOrCreateTerm, $seedPage, $adultMaleId): void {
  $series = $findOrCreateTerm('series', $name, [
    'field_sort_by' => $sortBy,
    'field_category' => [['target_id' => $categoryId]],
    'field_prisons' => [['target_id' => $adultMaleId]],
  ]);
  if ($series->get('field_sort_by')->value !== $sortBy || (int) $series->get('field_category')->target_id !== $categoryId) {
    throw new RuntimeException("Series '$name' does not match the test fixture; existing terms are not modified.");
  }
  $seedPage('Playwright seed ' . $name, (int) $series->id());
};

$seedSortedSeries($fixtureData['episodeSeries'], 'season_and_episode_asc', (int) $category->id());
$seedSortedSeries($fixtureData['releaseDateSeries'], 'release_date_desc', (int) $parentCategory->id());

print "ok\n";