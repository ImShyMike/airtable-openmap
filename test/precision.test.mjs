import assert from 'node:assert/strict';
import {test} from 'node:test';
import {blurLocations, maxZoomFor, parseDistance} from '../frontend/precision.mjs';

function distanceKm(a, b) {
    const rad = (degrees) => (degrees * Math.PI) / 180;
    const h =
        Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
        Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
    return 2 * 6378.1 * Math.asin(Math.sqrt(h));
}

test('keeps exact locations untouched', () => {
    const points = [{id: 'a', lat: 44.4759, lng: -73.2121}];
    assert.equal(blurLocations(points, 0), points);
});

test('stays valid and close by everywhere', () => {
    for (const km of [0.1, 1, 10, 100, 1000]) {
        const points = [];
        for (let lat = -90; lat <= 90; lat += 7.5) {
            for (let lng = -180; lng <= 180; lng += 11.25) points.push({id: `${lat}/${lng}`, lat, lng});
        }
        blurLocations(points, km).forEach((blurred, i) => {
            assert.ok(Math.abs(blurred.lat) <= 90 && Math.abs(blurred.lng) <= 180);
            assert.ok(distanceKm(points[i], blurred) <= km * 1.5, `${km} km at ${points[i].id}`);
        });
    }
});

test('gives nothing away about where in the square a record is', () => {
    const at = (lat, lng) => blurLocations([{id: 'rec1', lat, lng}], 100)[0];
    const {lat, lng} = at(44.4759, -73.2121);
    for (const [otherLat, otherLng] of [
        [44.4759, -73.2],
        [44.5, -73.2121],
        [44.49, -73.25],
    ]) {
        const other = at(otherLat, otherLng);
        assert.deepEqual([other.lat, other.lng], [lat, lng]);
    }
});

test('spreads neighbors out over the square', () => {
    const points = Array.from({length: 400}, (_, i) => ({
        id: `rec${i}`,
        lat: 44.4759 + i * 1e-6,
        lng: -73.2121,
    }));
    const blurred = blurLocations(points, 10);
    const quarters = [0, 0, 0, 0];
    const middle = (key) => {
        const values = blurred.map((point) => point[key]);
        return (Math.min(...values) + Math.max(...values)) / 2;
    };
    const [midLat, midLng] = [middle('lat'), middle('lng')];
    for (const {lat, lng} of blurred) quarters[(lat > midLat ? 2 : 0) + (lng > midLng ? 1 : 0)]++;
    assert.equal(new Set(blurred.map(({lat, lng}) => `${lat},${lng}`)).size, 400);
    assert.ok(Math.min(...quarters) > 60, quarters.join());
});

test('keeps records at the same place together, in any order', () => {
    const points = ['b', 'a', 'c'].map((id) => ({id, lat: 44.4759, lng: -73.2121}));
    const spots = [...blurLocations(points, 10), ...blurLocations([...points].reverse(), 10)];
    assert.equal(new Set(spots.map(({lat, lng}) => `${lat},${lng}`)).size, 1);
});

test('limits zoom more for bigger distances', () => {
    assert.equal(maxZoomFor(0), null);
    assert.ok(maxZoomFor(0.1) > maxZoomFor(1) && maxZoomFor(1) > maxZoomFor(100));
    assert.ok(maxZoomFor(1000) > 2);
});

test('reads typed distances', () => {
    assert.equal(parseDistance('2.5'), 2.5);
    assert.equal(parseDistance(' 2,5 '), 2.5);
    assert.equal(parseDistance('0'), 0.1);
    assert.equal(parseDistance('99999'), 1000);
    for (const text of ['', 'far', '-3', '1e3', null]) assert.equal(parseDistance(text), null);
});
