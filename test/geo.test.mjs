import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {findCountry, findRepeatedLabels, groupByCountry, heatIntensities, loadCountries, parseCoordinate} from '../frontend/geo.mjs';

const topology = JSON.parse(
    readFileSync(new URL('../node_modules/world-atlas/countries-50m.json', import.meta.url)),
);
const countries = loadCountries(topology);
const nameAt = (lat, lng) => findCountry(countries, lng, lat)?.name ?? null;

test('reads numbers and numeric text', () => {
    assert.equal(parseCoordinate(44.47, 90), 44.47);
    assert.equal(parseCoordinate(0, 90), 0);
    assert.equal(parseCoordinate(' -73.21 ', 180), -73.21);
    assert.equal(parseCoordinate('38,72', 90), 38.72);
});

test('rejects empty, invalid and out of range values', () => {
    for (const value of ['', ' ', null, undefined, NaN, 'abc', '1.2.3', '12, 13', [1], 91, '-91']) {
        assert.equal(parseCoordinate(value, 90), null);
    }
});

test('finds countries', () => {
    assert.equal(nameAt(44.4759, -73.2121), 'United States of America');
    assert.equal(nameAt(38.7223, -9.1393), 'Portugal');
    assert.equal(nameAt(1.3521, 103.8198), 'Singapore');
    assert.equal(nameAt(-29.6, 28.2), 'Lesotho');
    assert.equal(nameAt(-85, 40), 'Antarctica');
});

test('handles the 180° line', () => {
    assert.equal(nameAt(66.5, 179), 'Russia');
    assert.equal(nameAt(66.5, -175), 'Russia');
    assert.equal(nameAt(-16.8, 179.9), 'Fiji');
});

test('snaps coastal points but not the open ocean', () => {
    assert.equal(nameAt(38.69, -9.5), 'Portugal');
    assert.equal(nameAt(30, -40), null);
});

test('groups points by country', () => {
    const groups = groupByCountry(countries, [
        {id: 'a', lat: 38.72, lng: -9.14},
        {id: 'b', lat: 41.15, lng: -8.61},
        {id: 'c', lat: 30, lng: -40},
    ]);
    assert.deepEqual(groups.map(({country, ids}) => [country.name, ids]), [['Portugal', ['a', 'b']]]);
});

test('lowers heatmap intensity where points pile up', () => {
    const point = {lat: 44.47, lng: -73.21};
const at = (count) => heatIntensities(Array(count).fill(point), [0, 4], 28, 8);
    assert.deepEqual(at(1), [1.5, 1.5]);
    assert.deepEqual(at(1000).map((value) => value.toFixed(3)), ['0.400', '0.400']);
});

test('finds labels repeated at the same spot', () => {
    const spot = {lat: 44.47, lng: -73.21};
    const repeated = findRepeatedLabels([
        {id: 'a', ...spot, label: 'HQ'},
        {id: 'b', ...spot, label: 'HQ'},
        {id: 'c', ...spot, label: 'Cafe'},
        {id: 'd', lat: 38.72, lng: -9.14, label: 'HQ'},
    ]);
    assert.deepEqual([...repeated], ['b']);
});
