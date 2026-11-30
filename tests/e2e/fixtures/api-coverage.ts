/// <reference types="node" />

import { randomUUID } from 'crypto';
import { runDrushPhpScript } from '../helpers/drupalUser';

export interface ApiFixtureSpec {
  categories?: Record<string, string>;
  series?: Array<{
    key: string;
    name: string;
    sortBy?: string;
    categoryKey?: string;
  }>;
  nodes?: Array<{
    key: string;
    title: string;
    contentType?: string;
    categoryKey?: string;
    seriesKey?: string;
    publishedAt?: number;
    prioritised?: boolean;
    season?: number;
    episode?: number;
    releaseDate?: string;
  }>;
}

export interface ApiEntityReference {
  id: number;
  uuid: string;
}

export interface ApiFixture {
  nodeIds: number[];
  termIds: number[];
  categories: Record<string, ApiEntityReference>;
  series: Record<string, ApiEntityReference>;
  nodes: Record<string, ApiEntityReference>;
}

const apiFixtureScript = 'api-coverage.php';

export function createApiFixturePrefix(label: string): string {
  return `Playwright ${label} ${randomUUID().slice(0, 8)}`;
}

export function createApiFixture(spec: ApiFixtureSpec): ApiFixture {
  return JSON.parse(runDrushPhpScript(apiFixtureScript, ['create', JSON.stringify(spec)])) as ApiFixture;
}

export function cleanupApiFixture(fixture: ApiFixture): void {
  runDrushPhpScript(apiFixtureScript, ['cleanup', JSON.stringify({ nodeIds: fixture.nodeIds, termIds: fixture.termIds })]);
}

export async function withApiFixture<T>(spec: ApiFixtureSpec, action: (fixture: ApiFixture) => Promise<T>): Promise<T> {
  const fixture = createApiFixture(spec);
  try {
    return await action(fixture);
  } finally {
    cleanupApiFixture(fixture);
  }
}

export async function withAnonymousApiTestAccess<T>(action: () => Promise<T>): Promise<T> {
  const permissionState = JSON.parse(runDrushPhpScript(apiFixtureScript, ['grant-anonymous-access'])) as { hadPermission: boolean };
  try {
    return await action();
  } finally {
    runDrushPhpScript(apiFixtureScript, ['restore-anonymous-access', JSON.stringify(permissionState)]);
  }
}
