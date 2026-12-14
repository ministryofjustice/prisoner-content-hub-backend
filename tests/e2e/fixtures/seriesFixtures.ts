export const defaultSeriesTerm = process.env.PLAYWRIGHT_E2E_SERIES_TERM ?? '#AskNasa';
export const childCategory = process.env.PLAYWRIGHT_E2E_CATEGORY_TERM ?? 'Animated shorts';
const categorySuffix = childCategory === 'Animated shorts' ? '' : ` (${childCategory})`;
export const episodeSortedSeries = process.env.PLAYWRIGHT_E2E_EPISODE_SERIES_TERM ?? `Playwright E2E Episode Series${categorySuffix}`;
export const releaseDateSortedSeries = process.env.PLAYWRIGHT_E2E_RELEASE_DATE_SERIES_TERM ?? `Playwright E2E Release Date Series${categorySuffix}`;
export const parentCategory = 'Playwright E2E parent category';

export const episodeDetails = { season: '2', episode: '5' };
export const editedEpisodeDetails = { season: '7', episode: '9' };
export const releaseDate = '2026-01-15';
export const editedReleaseDate = '2026-03-20';
