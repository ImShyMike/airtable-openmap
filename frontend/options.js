export const MODES = [
    {id: 'dots', name: 'Dots'},
    {id: 'clusters', name: 'Clusters'},
    {id: 'heatmap', name: 'Heatmap'},
    {id: 'countries', name: 'Countries'},
];

export const MODE_SETTINGS = [{id: 'auto', name: 'Automatic'}, ...MODES];

const MAX_AUTO_DOTS = 10000;

export function resolveMode(mode, recordCount) {
    if (mode !== 'auto') return mode;
    return recordCount > MAX_AUTO_DOTS ? 'clusters' : 'dots';
}

export const MAP_STYLES = [
    {id: 'auto', name: 'Match Airtable'},
    {id: 'light', name: 'Light', url: 'https://tiles.openfreemap.org/styles/positron'},
    {id: 'dark', name: 'Dark', url: 'https://tiles.openfreemap.org/styles/dark'},
    {id: 'streets', name: 'Streets', url: 'https://tiles.openfreemap.org/styles/liberty'},
];

function guessField(table, pattern) {
    return table.fields.find(({name}) => pattern.test(name.trim())) ?? null;
}

export const guessLat = (table) => guessField(table, /^lat(itude)?\b/i) ?? guessField(table, /\blat(itude)?\b/i);
export const guessLng = (table) =>
    guessField(table, /^(lng|lon|long|longitude)\b/i) ??
    guessField(table, /\b(lng|lon|long|longitude)\b/i);

export function findMapStyle(mapStyle, colorScheme) {
    const id = mapStyle === 'auto' ? colorScheme : mapStyle;
    return {styleUrl: MAP_STYLES.find((style) => style.id === id).url, isDark: id === 'dark'};
}

export function uniqueFields(fields) {
    return [...new Set(fields.filter(Boolean))];
}
