import { expect, test } from '@playwright/test';
import { createStepRunner } from '../../../../helpers/stepScreenshots';
import {
  loginViaUi,
  runWithTemporaryUser,
} from '../../../../actions/authActions';
import { BasicPageCreationPOM } from '../../../../pages/nodeCreation/BasicPageCreationPOM';
import { appSettings } from '../../../../config/appSettings';
import {
  episodeDetails,
  episodeSortedSeries,
  releaseDate,
  releaseDateSortedSeries,
} from '../../../../fixtures/seriesFixtures';

const loginRole = appSettings.roles.lcmTest;

test.describe('basic page series fields', () => {
  test.describe.configure({ mode: 'serial', timeout: 120000 });

  test('season, episode and release date are hidden until a series is selected', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);

    await runWithTemporaryUser(loginRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await form.expectEpisodeFieldsVisible(false);
      await form.expectReleaseDateVisible(false);
    });
  });

  test('an episode-sorted series shows season and episode but not release date', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);

    await runWithTemporaryUser(loginRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await form.selectSeries(episodeSortedSeries);

      await form.expectEpisodeFieldsVisible(true);
      await form.expectReleaseDateVisible(false);
    });
  });

  test('a release-date-sorted series shows release date but not season and episode', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);

    await runWithTemporaryUser(loginRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await form.selectSeries(releaseDateSortedSeries);

      await form.expectReleaseDateVisible(true);
      await form.expectEpisodeFieldsVisible(false);
    });
  });

  test('changing the series swaps which fields are shown', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);

    await runWithTemporaryUser(loginRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await form.selectSeries(episodeSortedSeries);
      await form.expectEpisodeFieldsVisible(true);

      await form.selectSeriesRemoveButton(episodeSortedSeries);
      await form.selectSeries(releaseDateSortedSeries);

      await form.expectReleaseDateVisible(true);
      await form.expectEpisodeFieldsVisible(false);
    });
  });

  test('removing the series hides the series fields again', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);

    await runWithTemporaryUser(loginRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await form.selectSeries(episodeSortedSeries);
      await form.expectEpisodeFieldsVisible(true);

      await form.selectSeriesRemoveButton(episodeSortedSeries);
      await form.expectEpisodeFieldsVisible(false);
      await form.expectReleaseDateVisible(false);
    });
  });

  test('season and episode are saved on a page in an episode-sorted series', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const uniqueTitle = `Playwright series page ${Date.now()}`;

    await runWithTemporaryUser(loginRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await runStep('fill series page fields', async () => {
        await form.fillTitle(uniqueTitle);
        await form.fillSummary(`Playwright summary ${Date.now()}`);
        await form.fillBody(`Created by Playwright at ${new Date().toISOString()}`);
        await form.selectSeries(episodeSortedSeries);
        await form.fillSeasonAndEpisode(episodeDetails.season, episodeDetails.episode);
      });

      await runStep('save the page', async () => {
        await form.save();
        await form.expectNodeViewPage(uniqueTitle);
      });

      await runStep('verify season and episode were saved', async () => {
        await page.goto(`${new URL(page.url()).pathname.replace(/\/edit$/, '')}/edit`);
        await expect(form.seasonField()).toHaveValue(episodeDetails.season);
        await expect(form.episodeField()).toHaveValue(episodeDetails.episode);
      });
    });
  });

  test('release date is saved on a page in a release-date-sorted series', async ({ page }, testInfo) => {
    const runStep = createStepRunner(page, testInfo);
    const uniqueTitle = `Playwright dated page ${Date.now()}`;

    await runWithTemporaryUser(loginRole, async (user) => {
      const form = new BasicPageCreationPOM(page);
      await loginViaUi(page, user.username, user.password, runStep);
      await form.expectCreatePageAccessible();

      await runStep('fill dated page fields', async () => {
        await form.fillTitle(uniqueTitle);
        await form.fillSummary(`Playwright summary ${Date.now()}`);
        await form.fillBody(`Created by Playwright at ${new Date().toISOString()}`);
        await form.selectSeries(releaseDateSortedSeries);
        await form.fillReleaseDate(releaseDate);
      });

      await runStep('save the page', async () => {
        await form.save();
        await form.expectNodeViewPage(uniqueTitle);
      });

      await runStep('verify release date was saved', async () => {
        await page.goto(`${new URL(page.url()).pathname.replace(/\/edit$/, '')}/edit`);
        await expect(form.releaseDateField()).toHaveValue(releaseDate);
      });
    });
  });
});
