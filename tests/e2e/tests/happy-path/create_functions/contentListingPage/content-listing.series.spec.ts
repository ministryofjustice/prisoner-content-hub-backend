import { expect, test } from '@playwright/test';
import { createStepRunner } from '../../../../helpers/stepScreenshots';
import {
  loginViaUi,
  runWithTemporaryUser,
} from '../../../../actions/authActions';
import { BasicPageCreationPOM } from '../../../../pages/nodeCreation/BasicPageCreationPOM';
import { ContentListingPOM } from '../../../../pages/ContentListingPOM';
import { appSettings } from '../../../../config/appSettings';
import {
  editedEpisodeDetails,
  editedReleaseDate,
  episodeDetails,
  episodeSortedSeries,
  releaseDate,
  releaseDateSortedSeries,
} from '../../../../fixtures/seriesFixtures';

const publisherRole = appSettings.roles.studioAdminTest;
const statusFilter = { published: '1', unpublished: '2' };

test.describe('content listing for series content', () => {
  test.describe.configure({ mode: 'serial', timeout: 120000 });

  async function fillSeriesPage(form: BasicPageCreationPOM, title: string, series: string): Promise<void> {
    await form.fillTitle(title);
    await form.fillSummary(`Playwright summary ${Date.now()}`);
    await form.fillBody(`Created by Playwright at ${new Date().toISOString()}`);
    await form.selectSeries(series);
  }

  test('published episode appears in the listing with its series and keeps season and episode', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright published episode ${Date.now()}`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await runStep('publish an episode in an episode-sorted series', async () => {
        await fillSeriesPage(form, title, episodeSortedSeries);
        await form.fillSeasonAndEpisode(episodeDetails.season, episodeDetails.episode);
        await form.selectModerationState('published');
        await form.save();
        await form.expectNodeViewPage(title);
      });

      await runStep('verify the listing row', async () => {
        await listing.goto();
        await listing.filter({ title });
        await listing.expectRow(title, { type: 'Basic page', status: 'Published', series: episodeSortedSeries });
      });

      await runStep('verify season and episode on the edit form', async () => {
        await listing.openEdit(title);
        await expect(form.seasonField()).toHaveValue(episodeDetails.season);
        await expect(form.episodeField()).toHaveValue(episodeDetails.episode);
      });
    });
  });

  test('published dated item appears in the listing with its series and keeps its release date', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright published dated item ${Date.now()}`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await runStep('publish an item in a release-date-sorted series', async () => {
        await fillSeriesPage(form, title, releaseDateSortedSeries);
        await form.fillReleaseDate(releaseDate);
        await form.selectModerationState('published');
        await form.save();
        await form.expectNodeViewPage(title);
      });

      await runStep('verify the listing row', async () => {
        await listing.goto();
        await listing.filter({ title });
        await listing.expectRow(title, { type: 'Basic page', status: 'Published', series: releaseDateSortedSeries });
      });

      await runStep('verify the release date on the edit form', async () => {
        await listing.openEdit(title);
        await expect(form.releaseDateField()).toHaveValue(releaseDate);
      });
    });
  });

  test('a draft in a series is listed as unpublished and follows the status filter', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright draft episode ${Date.now()}`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await runStep('save an episode as a draft', async () => {
        await fillSeriesPage(form, title, episodeSortedSeries);
        await form.fillSeasonAndEpisode(episodeDetails.season, episodeDetails.episode);
        await form.selectModerationState('draft');
        await form.save();
        await form.expectNodeViewPage(title);
      });

      await runStep('verify it is listed as unpublished', async () => {
        await listing.goto();
        await listing.filter({ title });
        await listing.expectRow(title, { status: 'Unpublished', series: episodeSortedSeries });
      });

      await runStep('verify the status filter includes and excludes it', async () => {
        await listing.filter({ title, status: statusFilter.unpublished });
        await listing.expectRow(title, { status: 'Unpublished' });

        await listing.filter({ title, status: statusFilter.published });
        await listing.expectNoRow(title);
      });
    });
  });

  async function publishInSeries(
    form: BasicPageCreationPOM,
    title: string,
    series: string,
    fillSortFields: () => Promise<void>,
  ): Promise<void> {
    await form.expectCreatePageAccessible();
    await fillSeriesPage(form, title, series);
    await fillSortFields();
    await form.selectModerationState('published');
    await form.save();
    await form.expectNodeViewPage(title);
  }

  test('editing a published episode updates its title, season and episode', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright edit episode ${Date.now()}`;
    const editedTitle = `${title} edited`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);

      await runStep('publish an episode', async () => {
        await publishInSeries(form, title, episodeSortedSeries, () =>
          form.fillSeasonAndEpisode(episodeDetails.season, episodeDetails.episode));
      });

      await runStep('edit title, season and episode from the listing', async () => {
        await listing.editFromListing(title);
        await form.fillTitle(editedTitle);
        await form.fillSeasonAndEpisode(editedEpisodeDetails.season, editedEpisodeDetails.episode);
        await form.save();
        await listing.expectReturnedToListing();
      });

      await runStep('verify the listing shows the new title and not the old one', async () => {
        await listing.filter({ title: editedTitle });
        await listing.expectRow(editedTitle, { status: 'Published', series: episodeSortedSeries });
        await listing.filter({ title });
        await listing.expectNoExactTitle(title);
      });

      await runStep('verify the edited season and episode persisted', async () => {
        await listing.editFromListing(editedTitle);
        await expect(form.seasonField()).toHaveValue(editedEpisodeDetails.season);
        await expect(form.episodeField()).toHaveValue(editedEpisodeDetails.episode);
      });
    });
  });

  test('editing the release date of a published item persists', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright edit dated ${Date.now()}`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);

      await runStep('publish a dated item', async () => {
        await publishInSeries(form, title, releaseDateSortedSeries, () => form.fillReleaseDate(releaseDate));
      });

      await runStep('edit the release date from the listing', async () => {
        await listing.editFromListing(title);
        await expect(form.releaseDateField()).toHaveValue(releaseDate);
        await form.fillReleaseDate(editedReleaseDate);
        await form.save();
        await listing.expectReturnedToListing();
      });

      await runStep('verify the item is still listed and the new date persisted', async () => {
        await listing.filter({ title });
        await listing.expectRow(title, { status: 'Published', series: releaseDateSortedSeries });
        await listing.openEdit(title);
        await expect(form.releaseDateField()).toHaveValue(editedReleaseDate);
      });
    });
  });

  test('moving an item to another series updates the listing and swaps the fields', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright move series ${Date.now()}`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);

      await runStep('publish an episode', async () => {
        await publishInSeries(form, title, episodeSortedSeries, () =>
          form.fillSeasonAndEpisode(episodeDetails.season, episodeDetails.episode));
      });

      await runStep('move it to the release-date series', async () => {
        await listing.editFromListing(title);
        await form.expectEpisodeFieldsVisible(true);
        await form.selectSeriesRemoveButton(episodeSortedSeries);
        await form.selectSeries(releaseDateSortedSeries);
        await form.expectEpisodeFieldsVisible(false);
        await form.expectReleaseDateVisible(true);
        await form.fillReleaseDate(releaseDate);
        await form.save();
        await listing.expectReturnedToListing();
      });

      await runStep('verify the listing shows the new series only', async () => {
        await listing.filter({ title });
        await listing.expectRow(title, { status: 'Published', series: releaseDateSortedSeries });
        await expect(listing.row(title).locator('td.views-field-field-moj-series')).not.toContainText(episodeSortedSeries);
      });

      await runStep('verify the edit form shows the release date and no episode fields', async () => {
        await listing.openEdit(title);
        await form.expectReleaseDateVisible(true);
        await form.expectEpisodeFieldsVisible(false);
        await expect(form.releaseDateField()).toHaveValue(releaseDate);
      });
    });
  });

  test('archiving a published item lists it as unpublished and publishing again restores it', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright archive episode ${Date.now()}`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);

      await runStep('publish an episode', async () => {
        await publishInSeries(form, title, episodeSortedSeries, () =>
          form.fillSeasonAndEpisode(episodeDetails.season, episodeDetails.episode));
      });

      await runStep('archive it from the listing', async () => {
        await listing.editFromListing(title);
        await form.selectModerationState('unpublished');
        await form.save();
        await listing.expectReturnedToListing();
      });

      await runStep('verify it is unpublished and filtered out of published', async () => {
        await listing.filter({ title, status: statusFilter.unpublished });
        await listing.expectRow(title, { status: 'Unpublished', series: episodeSortedSeries });
        await listing.filter({ title, status: statusFilter.published });
        await listing.expectNoRow(title);
      });

      await runStep('publish it again', async () => {
        await listing.filter({ title });
        await listing.openEdit(title);
        await form.selectModerationState('published');
        await form.save();
        await listing.expectReturnedToListing();
      });

      await runStep('verify it is published again', async () => {
        await listing.filter({ title, status: statusFilter.published });
        await listing.expectRow(title, { status: 'Published', series: episodeSortedSeries });
      });
    });
  });

  test('a draft edit does not change the listed version until it is published', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const title = `Playwright draft edit ${Date.now()}`;
    const draftTitle = `${title} draft`;

    await runWithTemporaryUser(publisherRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      const listing = new ContentListingPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);

      await runStep('publish an episode', async () => {
        await publishInSeries(form, title, episodeSortedSeries, () =>
          form.fillSeasonAndEpisode(episodeDetails.season, episodeDetails.episode));
      });

      await runStep('save a new title as a draft', async () => {
        await listing.editFromListing(title);
        await form.fillTitle(draftTitle);
        await form.selectModerationState('draft');
        await form.save();
        await listing.expectReturnedToListing();
      });

      await runStep('verify the listing still shows the published title', async () => {
        await listing.filter({ title: draftTitle });
        await listing.expectNoRow(draftTitle);
        await listing.filter({ title });
        await listing.expectRow(title, { status: 'Published' });
      });

      await runStep('publish the draft', async () => {
        await listing.openEdit(title);
        await expect(form.titleField()).toHaveValue(draftTitle);
        await form.selectModerationState('published');
        await form.save();
        await listing.expectReturnedToListing();
      });

      await runStep('verify the listing now shows the new title', async () => {
        await listing.filter({ title: draftTitle });
        await listing.expectRow(draftTitle, { status: 'Published', series: episodeSortedSeries });
      });
    });
  });
});
