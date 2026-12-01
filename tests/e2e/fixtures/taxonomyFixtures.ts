import { Locator } from '@playwright/test';
import { BasicPageCreationPOM } from '../pages/nodeCreation/BasicPageCreationPOM';
import { defaultSeriesTerm } from './seriesFixtures';

export interface TaxonomyFixtures {
  name: string;
  term: string;
  field: (basicPage: BasicPageCreationPOM) => Locator;
  select: (basicPage: BasicPageCreationPOM) => Promise<void>;
  remove: (basicPage: BasicPageCreationPOM) => Promise<void>;
}

const categoryTerm = process.env.PLAYWRIGHT_E2E_CATEGORY_TERM ?? 'Animated shorts';
const prisonOwnerTerm = process.env.PLAYWRIGHT_E2E_PRISON_OWNER_TERM ?? 'Bedford';
const topicTerm = process.env.PLAYWRIGHT_E2E_TOPIC_TERM ?? 'Appeals';

export const taxonomyFixtures: TaxonomyFixtures[] = [
  {
    name: 'Category',
    term: categoryTerm,
    field: (basicPage) => basicPage.categoryField(),
    select: (basicPage) => basicPage.selectFirstCategory(categoryTerm),
    remove: (basicPage) => basicPage.selectFirstCategoryRemoveButton(),
  },
  {
    name: 'Prison owner',
    term: prisonOwnerTerm,
    field: (basicPage) => basicPage.prisonOwnerField(),
    select: (basicPage) => basicPage.selectPrisonOwner(prisonOwnerTerm),
    remove: (basicPage) => basicPage.selectPrisonOwnerRemoveButton(),
  },
  {
    name: 'Topic',
    term: topicTerm,
    field: (basicPage) => basicPage.topicField(),
    select: (basicPage) => basicPage.selectTopic(topicTerm),
    remove: (basicPage) => basicPage.selectTopicRemoveButton(),
  },
  {
    name: 'Series',
    term: defaultSeriesTerm,
    field: (basicPage) => basicPage.seriesField(),
    select: (basicPage) => basicPage.selectSeries(defaultSeriesTerm),
    remove: (basicPage) => basicPage.selectSeriesRemoveButton(),
  },
];