import {feature} from 'topojson-client';

const SNAP_DEGREES = 0.25;

export function parseCoordinate(value, limit) {
    let number = value;
    if (typeof value === 'string') {
        const text = value.trim();
        if (!/^[+-]?(\d+([.,]\d*)?|[.,]\d+)$/.test(text)) return null;
        number = Number(text.replace(',', '.'));
    }
    if (typeof number !== 'number' || !Number.isFinite(number)) return null;
    return Math.abs(number) <= limit ? number : null;
}

// Keeps rings continuous when they cross the 180° line, so they don't streak across the map.
function unwrapRing(ring) {
    const result = [ring[0]];
    let offset = 0;
    for (let i = 1; i < ring.length; i++) {
        const step = ring[i][0] - ring[i - 1][0];
        if (step > 180) offset -= 360;
        if (step < -180) offset += 360;
        result.push([ring[i][0] + offset, ring[i][1]]);
    }
    // A ring that doesn't close goes around the pole (Antarctica).
    if (offset !== 0) {
        const [endLng] = result[result.length - 1];
        const [startLng] = result[0];
        result.push([endLng, -90], [startLng, -90], result[0]);
    }
    return result;
}

export function loadCountries(topology) {
    return feature(topology, topology.objects.countries).features.map((country, index) => {
        const {type, coordinates} = country.geometry;
        const polygons = (type === 'Polygon' ? [coordinates] : coordinates).map((rings) => {
            // Antarctica's outline comes as a hole around the pole, with the pole as its outer ring.
            const unwrapped = rings
                .filter((ring) => ring.some(([, lat]) => lat > -89.9))
                .map(unwrapRing);
            let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
            for (const [lng, lat] of unwrapped[0]) {
                west = Math.min(west, lng);
                east = Math.max(east, lng);
                south = Math.min(south, lat);
                north = Math.max(north, lat);
            }
            return {rings: unwrapped, west, south, east, north};
        });
        return {index, name: country.properties.name, polygons};
    });
}

function isInside(rings, lng, lat) {
    let inside = false;
    for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [x1, y1] = ring[i];
            const [x2, y2] = ring[j];
            if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) {
                inside = !inside;
            }
        }
    }
    return inside;
}

function distanceToRings(rings, lng, lat) {
    const scale = Math.cos((lat * Math.PI) / 180);
    let best = Infinity;
    for (const ring of rings) {
        for (let i = 1; i < ring.length; i++) {
            const x1 = (ring[i - 1][0] - lng) * scale;
            const y1 = ring[i - 1][1] - lat;
            const dx = (ring[i][0] - lng) * scale - x1;
            const dy = ring[i][1] - lat - y1;
            const length = dx * dx + dy * dy;
            const t = length ? Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / length)) : 0;
            best = Math.min(best, Math.hypot(x1 + t * dx, y1 + t * dy));
        }
    }
    return best;
}

// Coastlines are simplified, so a point just off the coast goes to the nearest country.
export function findCountry(countries, lng, lat) {
    const margin = SNAP_DEGREES / Math.max(0.05, Math.cos((lat * Math.PI) / 180));
    let nearest = null;
    let nearestDistance = SNAP_DEGREES;
    for (const country of countries) {
        for (const {rings, west, south, east, north} of country.polygons) {
            if (lat < south - SNAP_DEGREES || lat > north + SNAP_DEGREES) continue;
            for (const x of [lng, lng + 360, lng - 360]) {
                if (x < west - margin || x > east + margin) continue;
                if (isInside(rings, x, lat)) return country;
                const distance = distanceToRings(rings, x, lat);
                if (distance < nearestDistance) {
                    nearest = country;
                    nearestDistance = distance;
                }
            }
        }
    }
    return nearest;
}

export function groupByCountry(countries, points) {
    const cache = new Map();
    const groups = new Map();
    for (const point of points) {
        const key = `${point.lng},${point.lat}`;
        if (!cache.has(key)) cache.set(key, findCountry(countries, point.lng, point.lat));
        const country = cache.get(key);
        if (!country) continue;
        if (!groups.has(country.index)) groups.set(country.index, {country, ids: []});
        groups.get(country.index).ids.push(point.id);
    }
    return [...groups.values()];
}

// Picks a heatmap intensity that makes the busiest spot reach full color, however many points there are.
export function heatIntensity(points, zoom, radius) {
    const worldSize = 512 * 2 ** zoom;
    const cells = new Map();
    let busiest = 1;
    for (const {lat, lng} of points) {
        const sin = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
        const x = (lng / 360 + 0.5) * worldSize;
        const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * worldSize;
        const key = `${Math.floor(x / radius)},${Math.floor(y / radius)}`;
        const count = (cells.get(key) ?? 0) + 1;
        cells.set(key, count);
        busiest = Math.max(busiest, count);
    }
    return Math.min(1.5, 2.5 / busiest);
}

// Finds points that share both their spot and their label with an earlier point.
export function findRepeatedLabels(points) {
    const seen = new Set();
    const repeated = new Set();
    for (const {id, lat, lng, label} of points) {
        const key = `${lat},${lng},${label}`;
        if (seen.has(key)) repeated.add(id);
        seen.add(key);
    }
    return repeated;
}
