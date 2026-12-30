export const DEFAULT_COLOR = '#2d7ff9';
export const NO_CHOICE_COLOR = '#8b8f9b';

export function isHexColor(value) {
    return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

// Accepts what people paste: with or without the #, in any case, and short codes like #abc.
export function parseHexColor(text) {
    const digits = text.trim().replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{6}$/.test(digits)) return `#${digits}`;
    if (/^[0-9a-f]{3}$/.test(digits)) return `#${[...digits].map((digit) => digit + digit).join('')}`;
    return null;
}

function channels(hex) {
    return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

function mix(hex, target, amount) {
    const mixed = channels(hex).map((value) => Math.round(value + (target - value) * amount));
    return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}

export function makePalette(color, isDark) {
    const tint = mix(color, 255, 0.7);
    const shade = mix(color, 0, 0.6);
    const [low, high] = isDark ? [shade, tint] : [tint, mix(color, 0, 0.35)];
    return {color, tint, shade, low, high, clear: `rgba(${channels(low).join(', ')}, 0)`};
}
