import assert from 'node:assert/strict';
import {test} from 'node:test';
import {blurLocation, maxZoomFor, parseDistance} from '../frontend/precision.mjs';

function distanceKm(a, b) {
    const rad = (degrees) => (degrees * Math.PI) / 180;
    const h =
        Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
        Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
    return 2 * 6378.1 * Math.asin(Math.sqrt(h));
}

test('keeps exact locations untouched', () => {
    const point = {id: 'a', lat: 44.4759, lng: -73.2121};
    assert.equal(blurLocation(point, 0), point);
});

test('stays valid and within the chosen distance everywhere', () => {
    for (const km of [0.1, 1, 10, 100, 1000]) {
        for (let lat = -90; lat <= 90; lat += 7.5) {
            for (let lng = -180; lng <= 180; lng += 11.25) {
                const blurred = blurLocation({lat, lng}, km);
                assert.ok(Math.abs(blurred.lat) <= 90 && Math.abs(blurred.lng) <= 180);
                assert.ok(distanceKm({lat, lng}, blurred) <= km, `${km} km at ${lat}, ${lng}`);
            }
        }
    }
});

test('gives neighbors the same spot', () => {
    const spot = blurLocation({lat: 44.4759, lng: -73.2121}, 10);
    const neighbor = blurLocation({lat: spot.lat + 0.01, lng: spot.lng - 0.01}, 10);
    assert.deepEqual(neighbor, spot);
    assert.deepEqual(blurLocation(spot, 10), spot);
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
