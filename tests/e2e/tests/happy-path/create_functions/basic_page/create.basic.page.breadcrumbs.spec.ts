import { expect, Page, test } from '@playwright/test';
import { createStepRunner } from '../../../../helpers/stepScreenshots';
import {
  loginViaUi,
  runWithTemporaryUser,
} from '../../../../actions/authActions';
import { fetchNodeBreadcrumbs, nodeIdFromUrl, titles } from '../../../../helpers/breadcrumbs';
import { BasicPageCreationPOM } from '../../../../pages/nodeCreation/BasicPageCreationPOM';
import { ContentListingPOM } from '../../../../pages/ContentListingPOM';
import { appSettings } from '../../../../config/appSettings';
import {
  childCategory,
  episodeDetails,
  episodeSortedSeries,
} from '../../../../fixtures/seriesFixtures';

const publisherRole = appSettings.roles.studioAdminTest;

test.describe('content breadcrumbs', () => {
  test.describe.configure({ mode: 'serial', timeout: 120000 });

  async function createPublished(page: Page, form: BasicPageCreationPOM, title: string, fillTaxonomy: () => Promise<void>): Promise<string> {
    await form.expectCreatePageAccessible();
    await form.fillTitle(title);
    await form.fillSummary(`Playwright summary ${Date.now()}`);
    await form.fillBody(`Created by Playwright at ${new Date().toISOString()}`);
    await fillTaxonomy();
    await form.selectModerationState('published');
    await form.save();
    await form.expectNodeViewPage(title);
    return nodeIdFromUrl(page.url());
  }

  test('trace navigation on new basic page breadcrumb', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright breadcrumb page ${Date.now()}`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);

      const nodeId = await createPublished(page, form, title, () => form.selectFirstCategory(childCategory));

      const breadcrumbs = await fetchNodeBreadcrumbs(page.request, 'page', nodeId);
      const trail = titles(breadcrumbs);

      expect(trail[0]).toBe('Home');
      expect(breadcrumbs[0].uri).toBe('/en');
      expect(trail.at(-1)).toBe(childCategory);
      expect(breadcrumbs.at(-1)?.uri).toMatch(/^\/en\/tags\/\d+$/);
    });
  });

  test('editing the title preserves the content breadcrumbs', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright breadcrumb edit ${Date.now()}`;
    const editedTitle = `${title} edited`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);

      const nodeId = await createPublished(page, form, title, async () => {
        await form.selectSeries(episodeSortedSeries);
        await form.fillSeasonAndEpisode(episodeDetails.season, episodeDetails.episode);
      });
      const before = await fetchNodeBreadcrumbs(page.request, 'page', nodeId);
      expect(titles(before).slice(-2)).toEqual([childCategory, episodeSortedSeries]);

      await runStep('edit the content title', async () => {
        await listing.editFromListing(title);
        await form.fillTitle(editedTitle);
        await form.selectModerationState('published');
        await form.save();
        await listing.expectReturnedToListing();
      });

      await listing.filter({ title: editedTitle });
      await listing.expectRow(editedTitle, { status: 'Published', series: episodeSortedSeries });
      const after = await fetchNodeBreadcrumbs(page.request, 'page', nodeId);
      expect(after).toEqual(before);
    });
  });
});
