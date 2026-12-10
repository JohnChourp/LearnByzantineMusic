import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

import {
  ANASTASIMATARION_ASSET_NAME,
  type HymnCatalog,
  parseAnastasimatarionCatalog,
} from '../logic/anastasimatarion/catalog';
import { ParsedDatasetCache } from '../logic/calendar/parsed-dataset-cache';

/** Reads and parses the catalog at a full address. */
export type CatalogReader = (url: string) => Promise<HymnCatalog>;

/** Where `scripts/copy-datasets.mjs` puts the native asset, from the page's base address. */
export const ANASTASIMATARION_CATALOG_PATH = `assets/datasets/${ANASTASIMATARION_ASSET_NAME}`;

const readCatalog: CatalogReader = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The hymn catalog could not be read: HTTP ${response.status}`);
  return parseAnastasimatarionCatalog(await response.text());
};

/**
 * The hymn catalog, as the native `AnastasimatarionCatalogLoader` (ClickUp 1amndjntq9d): read and parsed the first
 * time a page asks, then shared. A read that fails is not kept, so the next opening of the page tries again.
 */
@Injectable({ providedIn: 'root' })
export class AnastasimatarionCatalog {
  private readonly document = inject(DOCUMENT);
  private readonly cache = new ParsedDatasetCache<HymnCatalog>();
  private reader: CatalogReader = readCatalog;

  /** For tests: the reading of the catalog. */
  useReader(reader: CatalogReader): void {
    this.reader = reader;
  }

  load(): Promise<HymnCatalog> {
    const url = new URL(ANASTASIMATARION_CATALOG_PATH, this.document.baseURI).href;
    return this.cache.get(() => this.reader(url));
  }
}
