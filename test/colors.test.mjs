import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DEFAULT_COLOR, isHexColor, makePalette, parseHexColor} from '../frontend/colors.mjs';

function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map((start) => {
        const value = parseInt(hex.slice(start, start + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test('only accepts full hex colors', () => {
    assert.ok(isHexColor(DEFAULT_COLOR));
    for (const value of ['blue', '#fff', '', null, 5]) assert.equal(isHexColor(value), false);
});

test('keeps cluster text readable for any color', () => {
    for (const color of [DEFAULT_COLOR, '#000000', '#ffffff', '#ffff00', '#ff0000', '#00ff00', '#0000ff']) {
        const {tint, shade} = makePalette(color, false);
        const contrast = (luminance(tint) + 0.05) / (luminance(shade) + 0.05);
        assert.ok(contrast >= 4.5, `${color}: ${contrast.toFixed(2)}`);
    }
});

test('reads pasted hex codes', () => {
    for (const text of ['#2d7ff9', '2D7FF9', ' #2D7ff9\n']) assert.equal(parseHexColor(text), '#2d7ff9');
    assert.equal(parseHexColor('#aBc'), '#aabbcc');
    for (const text of ['', '#', 'blue', '#12', '#12345', '#1234567', '##123456']) {
        assert.equal(parseHexColor(text), null);
    }
});
