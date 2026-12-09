import { expect, Locator, Page } from '@playwright/test';
import { defaultSeriesTerm } from '../../fixtures/seriesFixtures';
import { describeTermsByName } from '../../helpers/drupalUser';

const defaultPreferredCategory = process.env.PLAYWRIGHT_E2E_CATEGORY_TERM ?? 'Animated shorts';
const defaultPreferredPrisonOwner = process.env.PLAYWRIGHT_E2E_PRISON_OWNER_TERM ?? 'Bedford';
const defaultPreferredTopic = process.env.PLAYWRIGHT_E2E_TOPIC_TERM ?? 'Appeals';
const categoryFieldId = '#edit-field-moj-top-level-categories';
const topicFieldId = '#edit-field-topics';
const seriesFieldId = '#edit-field-moj-series';
const prisonOwnerFieldId = '#edit-field-prison-owner';

export class NodeCreationTaxonomyPOM {
  private readonly pageErrors: string[] = [];
  private readonly autocompleteResponses: string[] = [];

  constructor(private readonly page: Page) {
    page.on('pageerror', (error) => this.pageErrors.push(error.message));
    page.on('response', async (response) => {
      if (!response.url().includes('/tagify_autocomplete/')) {
        return;
      }
      const body = await response.text().catch(() => '<unreadable>');
      const query = new URL(response.url()).search;
      this.autocompleteResponses.push(`${response.status()} ${query.slice(0, 80)} ${body.slice(0, 200)}`);
    });
  }

  categoryField(): Locator {
    return this.page.locator(categoryFieldId);
  }

  prisonOwnerField(): Locator {
    return this.page.locator(prisonOwnerFieldId);
  }

  topicField(): Locator {
    return this.page.locator(topicFieldId);
  }

  seriesField(): Locator {
    return this.page.locator(seriesFieldId);
  }

  categoryRemoveButton(preferredValue = defaultPreferredCategory): Locator {
    return this.tagifyRemoveButton(categoryFieldId, preferredValue);
  }

  prisonOwnerRemoveButton(preferredValue = defaultPreferredPrisonOwner): Locator {
    return this.tagifyRemoveButton(prisonOwnerFieldId, preferredValue);
  }

  topicRemoveButton(preferredValue = defaultPreferredTopic): Locator {
    return this.tagifyRemoveButton(topicFieldId, preferredValue);
  }

  seriesRemoveButton(preferredValue = defaultSeriesTerm): Locator {
    return this.tagifyRemoveButton(seriesFieldId, preferredValue);
  }

  private tagifyWrapper(fieldId: string): Locator {
    return this.page.locator(fieldId).locator('xpath=preceding-sibling::tags[1]');
  }

  private tagifyRemoveButton(fieldId: string, preferredValue: string): Locator {
    return this.tagifyWrapper(fieldId)
      .locator('tag')
      .filter({ hasText: preferredValue })
      .locator('.tagify__tag__removeBtn');
  }

  private async selectTagifyValue(fieldId: string, preferredValue: string): Promise<void> {
    const wrapper = this.tagifyWrapper(fieldId);
    const editor = wrapper.locator('.tagify__input[contenteditable]');
    const chip = wrapper.locator('tag').filter({ hasText: preferredValue });
    const suggestion = this.page
      .locator(`.tagify__dropdown__item[label="${preferredValue.replace(/"/g, '\\"')}"]`)
      .first();

    const isSelected = async (): Promise<boolean> => {
      try {
        const values: Array<{ entity_id?: string | number; label?: string }> = JSON.parse(
          await this.page.locator(fieldId).inputValue(),
        );
        return values.some((value) => value.label === preferredValue && value.entity_id != null);
      } catch {
        return false;
      }
    };

    try {
      // Tagify can drop a chip after the click on slow runners, so retry the whole selection.
      await expect(async () => {
        if (await isSelected()) {
          return;
        }
        if ((await chip.count()) > 0) {
          await chip.locator('.tagify__tag__removeBtn').click();
        }
        await editor.fill(preferredValue);
        await expect(suggestion).toBeVisible({ timeout: 15000 });
        await suggestion.click();
        await expect.poll(isSelected, {
          timeout: 30000,
          intervals: [100, 250, 500],
        }).toBe(true);
      }).toPass({ timeout: 90000 });
    } catch {
      throw new Error(
        `Tagify field ${fieldId} did not serialize "${preferredValue}". ` +
        `Input value: ${await this.page.locator(fieldId).inputValue()}. ` +
        `Tags: ${await wrapper.evaluate((element) => element.outerHTML)}. ` +
        `Page errors: ${JSON.stringify(this.pageErrors)}. ` +
        `Autocomplete responses: ${JSON.stringify(this.autocompleteResponses.slice(-5))}. ` +
        `Terms named "${preferredValue}" in database: ${describeTermsByName(preferredValue)}`
      );
    }

    await expect(chip).toBeVisible();
  }

  async selectPrisonOwner(preferredValue = defaultPreferredPrisonOwner): Promise<void> {
    await this.selectTagifyValue(prisonOwnerFieldId, preferredValue);
  }

  async selectFirstCategory(preferredValue = defaultPreferredCategory): Promise<void> {
    await this.selectTagifyValue(categoryFieldId, preferredValue);
  }

  async selectTopic(preferredValue: string): Promise<void> {
    await this.selectTagifyValue(topicFieldId, preferredValue);
  }

  async selectSeries(preferredValue: string): Promise<void> {
    await this.selectTagifyValue(seriesFieldId, preferredValue);
  }

  async selectFirstCategoryRemoveButton(preferredValue = defaultPreferredCategory): Promise<void> {
    await this.removeTagifyValue(this.categoryRemoveButton(preferredValue));
  }

  async selectPrisonOwnerRemoveButton(preferredValue = defaultPreferredPrisonOwner): Promise<void> {
    await this.removeTagifyValue(this.prisonOwnerRemoveButton(preferredValue));
  }

  async selectTopicRemoveButton(preferredValue = defaultPreferredTopic): Promise<void> {
    await this.removeTagifyValue(this.topicRemoveButton(preferredValue));
  }

  async selectSeriesRemoveButton(preferredValue = defaultSeriesTerm): Promise<void> {
    await this.removeTagifyValue(this.seriesRemoveButton(preferredValue));
  }

  private async removeTagifyValue(removeButton: Locator): Promise<void> {
    await expect(removeButton).toBeVisible();
    await removeButton.click();
  }
}
