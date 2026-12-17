import { randomUUID } from 'crypto';
import { test as base } from '@playwright/test';
import { loginViaUi, runWithTemporaryUser } from '../../../actions/authActions';
import { appSettings } from '../../../config/appSettings';
import { childCategory } from '../../../fixtures/seriesFixtures';
import { runDrushScript } from '../../../helpers/drupalUser';
import { createStepRunner } from '../../../helpers/stepScreenshots';
import { ContentListingPOM } from '../../../pages/ContentListingPOM';

interface OverviewFixture {
  listing: ContentListingPOM;
  prefix: string;
  firstTitle: string;
  secondTitle: string;
  firstAuthor: string;
  secondAuthor: string;
  ids: { first: number; second: number };
  draftTitle: string;
  awaitingTitle: string;
  passedReviewTitle: string;
}

const test = base.extend<{ overview: OverviewFixture }>({
  overview: async ({ page }, use, testInfo) => {
    const prefix = `Playwright overview ${randomUUID().slice(0, 8)}`;
    const firstTitle = `${prefix} Alpha`;
    const secondTitle = `${prefix} Bravo`;
    const draftTitle = `${prefix} Draft`;
    const awaitingTitle = `${prefix} Awaiting Review`;
    const passedReviewTitle = `${prefix} Passed Review`;

    await runWithTemporaryUser(appSettings.roles.studioAdminTest, async (firstAuthor) => {
      await runWithTemporaryUser(appSettings.roles.studioAdminTest, async (secondAuthor) => {
        const ids = JSON.parse(runDrushScript('content-overview.php', [JSON.stringify({
          category: childCategory,
          nodes: [
            {
              key: 'first',
              title: firstTitle,
              type: 'page',
              author: firstAuthor.username,
              language: 'en',
              published: true,
              category: `${prefix} category Alpha`,
              series: `${prefix} series Alpha`,
              topic: `${prefix} topic Alpha`,
              prison: 'Bedford',
            },
            {
              key: 'second',
              title: secondTitle,
              type: 'link',
              author: secondAuthor.username,
              language: 'cy',
              published: false,
              category: `${prefix} category Bravo`,
              series: `${prefix} series Bravo`,
              topic: `${prefix} topic Bravo`,
              prison: 'Berwyn',
            },
            {
              key: 'draft',
              title: draftTitle,
              type: 'page',
              author: firstAuthor.username,
              language: 'en',
              published: false,
              moderation_state: 'draft',
            },
            {
              key: 'awaiting',
              title: awaitingTitle,
              type: 'page',
              author: secondAuthor.username,
              language: 'cy',
              published: false,
              moderation_state: 'awaiting_review',
            },
            {
              key: 'passed',
              title: passedReviewTitle,
              type: 'page',
              author: firstAuthor.username,
              language: 'cy',
              published: false,
              moderation_state: 'passed_review',
            },
          ],
        })])) as { first: number; second: number; draft: number; awaiting: number; passed: number };
        const listing = new ContentListingPOM(page);

        await loginViaUi(page, firstAuthor.username, firstAuthor.password, createStepRunner(page, testInfo));
        await listing.goto();
        await use({
          listing,
          prefix,
          firstTitle,
          secondTitle,
          firstAuthor: firstAuthor.username,
          secondAuthor: secondAuthor.username,
          ids,
          draftTitle,
          awaitingTitle,
          passedReviewTitle,
        });
      });
    });
  },
});

async function expectResults(listing: ContentListingPOM, included: string, excluded: string): Promise<void> {
  await listing.expectRow(included);
  await listing.expectNoRow(excluded);
}

test.describe('content overview General filters', () => {
  test('filter title by a partial match', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    await listing.filter({ title: `${prefix} Alp` });
    await expectResults(listing, firstTitle, secondTitle);
  });

  test('filter by exact content ID', async ({ overview: { listing, prefix, firstTitle, secondTitle, ids } }) => {
    await listing.filter({ title: prefix, id: String(ids.first) });
    await expectResults(listing, firstTitle, secondTitle);

    await listing.filter({ title: prefix, id: String(ids.second) });
    await expectResults(listing, secondTitle, firstTitle);
  });

  test('filter by content type', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    await listing.filter({ title: prefix, type: 'page' });
    await expectResults(listing, firstTitle, secondTitle);

    await listing.filter({ title: prefix, type: 'link' });
    await expectResults(listing, secondTitle, firstTitle);
  });

  test('filter by published status', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    await listing.filter({ title: prefix, status: '1' });
    await expectResults(listing, firstTitle, secondTitle);

    await listing.filter({ title: prefix, status: '2' });
    await expectResults(listing, secondTitle, firstTitle);
  });

  test('filter by author', async ({ overview: { listing, prefix, firstTitle, secondTitle, firstAuthor, secondAuthor } }) => {
    await listing.filter({ title: prefix, author: firstAuthor });
    await expectResults(listing, firstTitle, secondTitle);

    await listing.filter({ title: prefix, author: secondAuthor });
    await expectResults(listing, secondTitle, firstTitle);
  });

  test('filter by language', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    await listing.filter({ title: prefix, language: 'en' });
    await expectResults(listing, firstTitle, secondTitle);

    await listing.filter({ title: prefix, language: 'cy' });
    await expectResults(listing, secondTitle, firstTitle);
  });

  test('filter by category', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    const firstCategory = `${prefix} category Alpha`;
    const secondCategory = `${prefix} category Bravo`;
    await listing.goto();
    await listing.filterTaxonomy({ category: firstCategory });
    await expectResults(listing, firstTitle, secondTitle);

    await listing.goto();
    await listing.filterTaxonomy({ category: secondCategory });
    await expectResults(listing, secondTitle, firstTitle);
  });

  test('filter by series', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    const firstSeries = `${prefix} series Alpha`;
    const secondSeries = `${prefix} series Bravo`;
    await listing.goto();
    await listing.filterTaxonomy({ series: firstSeries });
    await expectResults(listing, firstTitle, secondTitle);

    await listing.goto();
    await listing.filterTaxonomy({ series: secondSeries });
    await expectResults(listing, secondTitle, firstTitle);
  });

  test('filter by topic', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    const firstTopic = `${prefix} topic Alpha`;
    await listing.goto();
    await listing.filterTaxonomy({ topics: firstTopic });
    await expectResults(listing, firstTitle, secondTitle);
  });

  test('filter by prison', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    await listing.goto();
    await listing.filterTaxonomy({ prisons: ['Bedford'] });
    await expectResults(listing, firstTitle, secondTitle);

    await listing.goto();
    await listing.filterTaxonomy({ prisons: ['Berwyn'] });
    await expectResults(listing, secondTitle, firstTitle);
  });

  test('moderated content filters independently by title', async ({
    overview: { listing, draftTitle, awaitingTitle, passedReviewTitle },
  }) => {
    await listing.gotoModerated();
    await listing.filterModerated({ title: 'Draft' });
    await listing.expectRow(draftTitle);
    await listing.expectNoRow(awaitingTitle);
    await listing.expectNoRow(passedReviewTitle);
  });

  test('moderated content filters independently by content type', async ({
    overview: { listing, draftTitle, awaitingTitle, passedReviewTitle },
  }) => {
    await listing.gotoModerated();
    await listing.filterModerated({ type: 'page' });
    await listing.expectRow(draftTitle);
    await listing.expectRow(awaitingTitle);
    await listing.expectRow(passedReviewTitle);
  });

  test('moderated content filters independently by moderation state', async ({
    overview: { listing, draftTitle, awaitingTitle, passedReviewTitle },
  }) => {
    await listing.gotoModerated();
    await listing.filterModerated({ moderationState: 'basic_editorial-draft' });
    await listing.expectRow(draftTitle);
    await listing.expectNoRow(awaitingTitle);
    await listing.expectNoRow(passedReviewTitle);

    await listing.gotoModerated();
    await listing.filterModerated({ moderationState: 'basic_editorial-awaiting_review' });
    await listing.expectRow(awaitingTitle);
    await listing.expectNoRow(draftTitle);
    await listing.expectNoRow(passedReviewTitle);

    await listing.gotoModerated();
    await listing.filterModerated({ moderationState: 'basic_editorial-passed_review' });
    await listing.expectRow(passedReviewTitle);
    await listing.expectNoRow(draftTitle);
    await listing.expectNoRow(awaitingTitle);
  });

  test('moderated content filters independently by language', async ({
    overview: { listing, draftTitle, awaitingTitle, passedReviewTitle },
  }) => {
    await listing.gotoModerated();
    await listing.filterModerated({ language: 'en' });
    await listing.expectRow(draftTitle);
    await listing.expectNoRow(awaitingTitle);
    await listing.expectNoRow(passedReviewTitle);

    await listing.gotoModerated();
    await listing.filterModerated({ language: 'cy' });
    await listing.expectRow(awaitingTitle);
    await listing.expectRow(passedReviewTitle);
    await listing.expectNoRow(draftTitle);
  });

  test('moderated content combines title, type, moderation state and language filters', async ({
    overview: { listing, awaitingTitle, draftTitle, passedReviewTitle },
  }) => {
    await listing.gotoModerated();
    await listing.filterModerated({
      title: 'Awaiting Review',
      type: 'page',
      moderationState: 'basic_editorial-awaiting_review',
      language: 'cy',
    });
    await listing.expectRow(awaitingTitle);
    await listing.expectNoRow(draftTitle);
    await listing.expectNoRow(passedReviewTitle);
  });

  test('clearing filters restores both results', async ({ overview: { listing, prefix, firstTitle, secondTitle } }) => {
    await listing.filter({ title: prefix, language: 'cy' });
    await expectResults(listing, secondTitle, firstTitle);

    await listing.goto();
    await listing.filter({ title: prefix });
    await listing.expectRow(firstTitle);
    await listing.expectRow(secondTitle);
    await listing.expectLanguageFilter('All');
  });
});
