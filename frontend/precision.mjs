const KM_PER_DEGREE = 111.32;
const MIN_KM = 0.1;
const MAX_KM = 1000;
const PIXELS_PER_SQUARE = 130;
const KM_PER_PIXEL_AT_ZOOM_0 = 78.27;

export const DEFAULT_CUSTOM_KM = 5;
export const DETAIL_LEVELS = [
    {id: 'exact', name: 'Exact', km: 0},
    {id: '1km', name: 'About 1 km', km: 1},
    {id: '10km', name: 'About 10 km', km: 10},
    {id: '100km', name: 'About 100 km', km: 100},
    {id: 'custom', name: 'Custom'},
];

export function parseDistance(value) {
    const text = String(value ?? '').trim();
    if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(text)) return null;
    const km = Number(text.replace(',', '.'));
    return Math.min(MAX_KM, Math.max(MIN_KM, km));
}

// Moves a point to the middle of its grid square, so everyone in a square shares one spot.
export function blurLocation(point, km) {
    if (!km) return point;
    const rows = Math.max(1, Math.round((180 * KM_PER_DEGREE) / km));
    const row = Math.min(rows - 1, Math.floor(((point.lat + 90) / 180) * rows));
    const lat = ((row + 0.5) / rows) * 180 - 90;

    const circumference = 360 * KM_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
    const columns = Math.max(1, Math.round(circumference / km));
    const column = Math.floor(((point.lng + 180) / 360) * columns) % columns;
    const lng = ((column + 0.5) / columns) * 360 - 180;
    return {...point, lat, lng};
}

// Stops the zoom before a square gets big enough to look like an exact address.
export function maxZoomFor(km) {
    if (!km) return null;
    return Math.log2((PIXELS_PER_SQUARE * KM_PER_PIXEL_AT_ZOOM_0) / km);
}
