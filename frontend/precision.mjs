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

// Turns text into a repeatable number from 0 up to 1.
function hashToFraction(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
        hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    }
    hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
    hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
    return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}

// The new spot may only depend on the grid square and the seed. Using the real location for
// anything else would let someone work back to it.
function moveWithinSquare(point, km, seed) {
    const rows = Math.max(1, Math.round((180 * KM_PER_DEGREE) / km));
    const row = Math.min(rows - 1, Math.floor(((point.lat + 90) / 180) * rows));
    const middle = ((row + 0.5) / rows) * 180 - 90;

    const circumference = 360 * KM_PER_DEGREE * Math.cos((middle * Math.PI) / 180);
    const columns = Math.max(1, Math.round(circumference / km));
    const column = Math.floor(((point.lng + 180) / 360) * columns) % columns;
    return {
        ...point,
        lat: ((row + hashToFraction(`${seed}:lat`)) / rows) * 180 - 90,
        lng: ((column + hashToFraction(`${seed}:lng`)) / columns) * 360 - 180,
    };
}

// Records at the same place share a seed, so they stay together.
export function blurLocations(points, km) {
    if (!km) return points;
    const seeds = new Map();
    const keyOf = ({lat, lng}) => `${lat},${lng}`;
    for (const point of points) {
        const seed = seeds.get(keyOf(point));
        if (seed === undefined || point.id < seed) seeds.set(keyOf(point), point.id);
    }
    return points.map((point) => moveWithinSquare(point, km, seeds.get(keyOf(point))));
}

// Stops the zoom before a square gets big enough to look like an exact address.
export function maxZoomFor(km) {
    if (!km) return null;
    return Math.log2((PIXELS_PER_SQUARE * KM_PER_PIXEL_AT_ZOOM_0) / km);
}
