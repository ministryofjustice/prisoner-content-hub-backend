import { APIRequestContext, expect } from '@playwright/test';

export interface Breadcrumb {
  title: string;
  uri: string;
}

export function nodeIdFromUrl(url: string): string {
  const match = url.match(/\/node\/(\d+)/);
  if (!match) {
    throw new Error(`Could not read a node id from ${url}`);
  }
  return match[1];
}

export async function fetchNodeBreadcrumbs(request: APIRequestContext, bundle: string, nodeId: string): Promise<Breadcrumb[]> {
  const response = await request.get(`/jsonapi/node/${bundle}?filter[drupal_internal__nid]=${nodeId}`);
  expect(response.status(), `JSON:API request for node ${nodeId}`).toBe(200);

  const body = await response.json();
  expect(body.data, `JSON:API result for node ${nodeId}`).toHaveLength(1);
  return body.data[0].attributes.breadcrumbs ?? [];
}

export const titles = (breadcrumbs: Breadcrumb[]): string[] => breadcrumbs.map((breadcrumb) => breadcrumb.title);
