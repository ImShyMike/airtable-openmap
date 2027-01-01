import {feature} from 'topojson-client';

const SNAP_DEGREES = 0.25;
const BAND_DEGREES = 0.25;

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

// Groups a polygon's edges by latitude, so a lookup only checks the few at the right height.
function bandEdges(rings, south, north) {
    const count = Math.max(1, Math.ceil((north - south) / BAND_DEGREES));
    const bands = Array.from({length: count}, () => []);
    const bandAt = (lat) =>
        Math.max(0, Math.min(count - 1, Math.floor((lat - south) / BAND_DEGREES)));
    for (const ring of rings) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
            const [x1, y1] = ring[i];
            const [x2, y2] = ring[j];
            const last = bandAt(Math.max(y1, y2));
            for (let band = bandAt(Math.min(y1, y2)); band <= last; band++) {
                bands[band].push(x1, y1, x2, y2);
            }
        }
    }
    return {bands, bandAt};
}

function isInside(polygon, lng, lat) {
    polygon.edges ??= bandEdges(polygon.rings, polygon.south, polygon.north);
    const edges = polygon.edges.bands[polygon.edges.bandAt(lat)];
    let inside = false;
    for (let i = 0; i < edges.length; i += 4) {
        const x1 = edges[i];
        const y1 = edges[i + 1];
        const x2 = edges[i + 2];
        const y2 = edges[i + 3];
        if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) {
            inside = !inside;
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

function* polygonsNear(countries, lng, lat, margin) {
    const lngMargin = margin / Math.max(0.05, Math.cos((lat * Math.PI) / 180));
    for (const country of countries) {
        for (const polygon of country.polygons) {
            const {west, south, east, north} = polygon;
            if (lat < south - margin || lat > north + margin) continue;
            for (const x of [lng, lng + 360, lng - 360]) {
                if (x >= west - lngMargin && x <= east + lngMargin) yield {country, polygon, x};
            }
        }
    }
}

export function findCountry(countries, lng, lat) {
    for (const {country, polygon, x} of polygonsNear(countries, lng, lat, 0)) {
        if (isInside(polygon, x, lat)) return country;
    }
    // Coastlines are simplified, so a point just off the coast goes to the nearest country.
    let nearest = null;
    let nearestDistance = SNAP_DEGREES;
    for (const {country, polygon, x} of polygonsNear(countries, lng, lat, SNAP_DEGREES)) {
        const distance = distanceToRings(polygon.rings, x, lat);
        if (distance < nearestDistance) {
            nearest = country;
            nearestDistance = distance;
        }
    }
    return nearest;
}

const MAX_REMEMBERED_PLACES = 500000;
const placesByCountries = new WeakMap();

export function groupByCountry(countries, points) {
    let places = placesByCountries.get(countries);
    if (!places || places.size > MAX_REMEMBERED_PLACES) {
        places = new Map();
        placesByCountries.set(countries, places);
    }
    const groups = new Map();
    for (const point of points) {
        const key = `${point.lng},${point.lat}`;
        let country = places.get(key);
        if (country === undefined) {
            country = findCountry(countries, point.lng, point.lat);
            places.set(key, country);
        }
        if (!country) continue;
        if (!groups.has(country.index)) groups.set(country.index, {country, ids: []});
        groups.get(country.index).ids.push(point.id);
    }
    return [...groups.values()];
}

// Joins spots within a radius of each other, the same way MapLibre's clustering does.
function mergeSpots(spots, radius) {
    const keyOf = (column, row) => column * 2 ** 26 + row;
    const cells = new Map();
    for (const spot of spots) {
        const key = keyOf(Math.floor(spot.x / radius), Math.floor(spot.y / radius));
        if (cells.has(key)) cells.get(key).push(spot);
        else cells.set(key, [spot]);
    }
    const taken = new Set();
    const merged = [];
    for (const spot of spots) {
        if (taken.has(spot)) continue;
        const column = Math.floor(spot.x / radius);
        const row = Math.floor(spot.y / radius);
        let x = 0;
        let y = 0;
        let count = 0;
        for (let c = column - 1; c <= column + 1; c++) {
            for (let r = row - 1; r <= row + 1; r++) {
                for (const other of cells.get(keyOf(c, r)) ?? []) {
                    if (taken.has(other)) continue;
                    if (Math.hypot(other.x - spot.x, other.y - spot.y) > radius) continue;
                    taken.add(other);
                    x += other.x * other.count;
                    y += other.y * other.count;
                    count += other.count;
                }
            }
        }
        merged.push({x: x / count, y: y / count, count});
    }
    return merged;
}

const HEAT_PEAKS_CHECKED = 20;
// How much hotter than full color the busiest spot gets, which lifts everything below it.
const HEAT_BOOST = 1.6;
// Below 1, so quiet places still show next to very busy ones.
export const HEAT_WEIGHT_POWER = 1 / 3;

// Picks a heatmap intensity per zoom level that makes the busiest spot reach full color, however
// many points there are.
export function heatIntensities(points, zooms, radius, mergeRadius) {
    let spots = points.map(({lat, lng}) => {
        const sin = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
        return {
            x: lng / 360 + 0.5,
            y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI),
            count: 1,
        };
    });
    const intensities = new Map();
    for (const zoom of zooms.slice().sort((a, b) => b - a)) {
        const worldSize = 512 * 2 ** zoom;
        spots = mergeSpots(spots, mergeRadius / worldSize);
        const busiest = spots.slice().sort((a, b) => b.count - a.count).slice(0, HEAT_PEAKS_CHECKED);
        let peak = 1;
        for (const {x, y} of busiest) {
            let heat = 0;
            for (const spot of spots) {
                const distance = (Math.hypot(spot.x - x, spot.y - y) * worldSize) / radius;
                if (distance < 1) {
                    heat += spot.count ** HEAT_WEIGHT_POWER * Math.exp(-4.5 * distance ** 2);
                }
            }
            peak = Math.max(peak, heat);
        }
        intensities.set(zoom, Math.min(1.5, (2.5 * HEAT_BOOST) / peak));
    }
    return zooms.map((zoom) => intensities.get(zoom));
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
