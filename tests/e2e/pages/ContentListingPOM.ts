import { expect, Locator, Page } from '@playwright/test';

export interface ListingRowExpectation {
  type?: string;
  status?: string;
  series?: string;
}

interface GeneralFilters {
  title?: string;
  status?: string;
  type?: string;
  id?: string;
  author?: string;
  language?: string;
}

interface TaxonomyFilters {
  category?: string;
  series?: string;
  topics?: string;
  prisons?: string[];
}

export class ContentListingPOM {
  constructor(private readonly page: Page) {}

  async goto(): Promise<void> {
    await this.page.goto('/admin/content');
    await expect(this.page).toHaveURL(/\/admin\/content/);
  }

  async gotoModerated(): Promise<void> {
    await this.page.goto('/admin/content/moderated');
    await expect(this.page).toHaveURL(/\/admin\/content\/moderated/);
  }

  async filterModerated({
    title = '',
    type = 'All',
    moderationState = 'All',
    language = 'All',
  }: {
    title?: string;
    type?: string;
    moderationState?: string;
    language?: string;
  }): Promise<void> {
    await this.page.locator('input[name="title"]').fill(title);
    await this.page.locator('select[name="type"]').selectOption(type);
    await this.page.locator('select[name="moderation_state"]').selectOption(moderationState);
    await this.page.locator('select[name="langcode"]').selectOption(language);
    await this.page.locator('#edit-submit-moderated-content').first().click();
  }

  async filter({ title = '', status = 'All', type = 'All', id, author, language }: GeneralFilters): Promise<void> {
    await this.page.locator('#edit-title').fill(title);
    await this.page.locator('#edit-status').selectOption(status);
    await this.page.locator('#edit-type').selectOption(type);
    if (id !== undefined) {
      await this.page.locator('input[name="nid"]').fill(id);
    }
    if (author !== undefined) {
      await this.page.locator('input[name="uid"]').fill(author);
    }
    if (language !== undefined) {
      await this.page.locator('select[name="langcode"]').selectOption(language);
    }
    await this.page.locator('#edit-submit-content').first().click();
  }

  async expectLanguageFilter(value: string): Promise<void> {
    await expect(this.page.locator('select[name="langcode"]')).toHaveValue(value);
  }

  async filterTaxonomy({ category, series, topics, prisons }: TaxonomyFilters): Promise<void> {
    if (category !== undefined) {
      await this.page.locator('input[name="field_moj_top_level_categories_target_id"]').fill(category);
    }
    if (series !== undefined) {
      await this.page.locator('input[name="field_moj_series_target_id"]').fill(series);
    }
    if (topics !== undefined) {
      await this.page.locator('input[name="field_topics_target_id"]').fill(topics);
    }
    if (prisons !== undefined) {
      await this.page.locator('select[name="field_prisons_target_id[]"]').selectOption(
        prisons.map((prison) => ({ label: `-${prison}` })),
      );
    }
    await this.page.locator('#edit-submit-content').first().click();
  }

  row(title: string): Locator {
    return this.page
      .locator('table tbody tr')
      .filter({ has: this.page.locator('td.views-field-title', { hasText: title }) });
  }

  async expectRow(title: string, { type, status, series }: ListingRowExpectation = {}): Promise<void> {
    const row = this.row(title);
    await expect(row).toHaveCount(1);
    if (type) {
      await expect(row.locator('td.views-field-type')).toContainText(type);
    }
    if (status) {
      await expect(row.locator('td.views-field-status')).toContainText(status);
    }
    if (series) {
      await expect(row.locator('td.views-field-field-moj-series')).toContainText(series);
    }
  }

  async expectNoRow(title: string): Promise<void> {
    await expect(this.row(title)).toHaveCount(0);
  }

  async expectNoExactTitle(title: string): Promise<void> {
    await expect(this.page.locator('table tbody td.views-field-title').getByRole('link', { name: title, exact: true })).toHaveCount(0);
  }

  async openEdit(title: string): Promise<void> {
    await this.row(title).locator('td.views-field-operations a', { hasText: 'Edit' }).first().click();
    await expect(this.page).toHaveURL(/\/node\/\d+\/edit/);
  }

  async editFromListing(title: string): Promise<void> {
    await this.goto();
    await this.filter({ title });
    await this.openEdit(title);
  }

  async expectReturnedToListing(): Promise<void> {
    await expect(this.page).toHaveURL(/\/admin\/content/);
  }
}
