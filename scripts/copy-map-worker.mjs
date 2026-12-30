// Airtable extensions ship as a single file, and its bundler only imports .md files as text.
import {copyFileSync, mkdirSync} from 'node:fs';

const root = new URL('../', import.meta.url);
mkdirSync(new URL('frontend/generated/', root), {recursive: true});
copyFileSync(
    new URL('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', root),
    new URL('frontend/generated/maplibre-worker.md', root),
);
