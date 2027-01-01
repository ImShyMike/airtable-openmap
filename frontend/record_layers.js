import {findRepeatedLabels, HEAT_WEIGHT_POWER, heatIntensities} from './geo.mjs';

export const CLUSTER_MAX_ZOOM = 17;
const FONT = ['Noto Sans Regular'];
const HEAT_RADIUS = 28;
const HEAT_MERGE_RADIUS = 8;
const HEAT_ZOOMS = [0, 2, 4, 6, 8, 10, 12, 14, 16];
const FADE_MS = 300;
const LOAD_TIMEOUT_MS = 2000;
const CLICKABLE_LAYERS = ['record-dots', 'record-clusters', 'record-countries'];
const OPACITY_PROPERTIES = {
    circle: ['circle-opacity', 'circle-stroke-opacity'],
    symbol: ['text-opacity'],
    heatmap: ['heatmap-opacity'],
    fill: ['fill-opacity'],
};

function toGeoJson(mode, points, countryGroups) {
    if (mode === 'countries') {
        return {
            type: 'FeatureCollection',
            features: countryGroups.map(({country, ids}) => ({
                type: 'Feature',
                properties: {index: country.index, name: country.name, count: ids.length},
                geometry: {
                    type: 'MultiPolygon',
                    coordinates: country.polygons.map(({rings}) => rings),
                },
            })),
        };
    }
    const repeated = findRepeatedLabels(points);
    return {
        type: 'FeatureCollection',
        features: points.map(({id, lat, lng, label, color}) => ({
            type: 'Feature',
            properties: {
                id,
                label,
                mapLabel: repeated.has(id) ? '' : label,
                ...(color ? {color} : null),
            },
            geometry: {type: 'Point', coordinates: [lng, lat]},
        })),
    };
}

function dotLayers(palette, isDark, {filter, minzoom = 0} = {}) {
    const shared = {minzoom, ...(filter ? {filter} : null)};
    return [
        {
            ...shared,
            id: 'record-dots',
            type: 'circle',
            paint: {
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 4, 12, 7],
                'circle-color': ['coalesce', ['get', 'color'], palette.color],
                'circle-stroke-width': 1.5,
                'circle-stroke-color': isDark ? '#1b1b1f' : '#ffffff',
            },
        },
        {
            ...shared,
            id: 'record-labels',
            type: 'symbol',
            layout: {
                'text-field': ['get', 'mapLabel'],
                'text-font': FONT,
                'text-size': 12,
                'text-max-width': 12,
                'text-variable-anchor': ['top', 'bottom', 'left', 'right'],
                'text-radial-offset': 0.8,
            },
            paint: {
                'text-color': isDark ? '#ffffff' : '#1d1f25',
                'text-halo-color': isDark ? '#1b1b1f' : '#ffffff',
                'text-halo-width': 1.5,
            },
        },
    ];
}

function layersFor({mode, palette, isDark, points, countryGroups}) {
    const {color, tint, shade, low, high, clear} = palette;
    if (mode === 'clusters') {
        return [
            {
                id: 'record-clusters',
                type: 'circle',
                filter: ['has', 'point_count'],
                paint: {
                    'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 100, 24, 1000, 30],
                    'circle-color': tint,
                    'circle-stroke-width': 2,
                    'circle-stroke-color': color,
                },
            },
            {
                id: 'record-cluster-counts',
                type: 'symbol',
                filter: ['has', 'point_count'],
                layout: {
                    'text-field': ['get', 'point_count_abbreviated'],
                    'text-font': FONT,
                    'text-size': 13,
                    'text-allow-overlap': true,
                },
                paint: {'text-color': shade},
            },
            ...dotLayers(palette, isDark, {filter: ['!', ['has', 'point_count']]}),
        ];
    }
    if (mode === 'heatmap') {
        return [
            {
                id: 'record-heat',
                type: 'heatmap',
                source: 'merged',
                paint: {
                    'heatmap-weight': [
                        '^',
                        ['coalesce', ['get', 'point_count'], 1],
                        HEAT_WEIGHT_POWER,
                    ],
                    'heatmap-radius': HEAT_RADIUS,
                    'heatmap-intensity': [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        ...getHeatStops(points),
                    ],
                    'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.9, 14, 0.4],
                    'heatmap-color': [
                        'interpolate',
                        ['linear'],
                        ['heatmap-density'],
                        0,
                        clear,
                        0.1,
                        low,
                        0.45,
                        color,
                        1,
                        high,
                    ],
                },
            },
            ...dotLayers(palette, isDark, {minzoom: 11}),
        ];
    }
    if (mode === 'countries') {
        const maxCount = countryGroups.reduce((max, {ids}) => Math.max(max, ids.length), 1);
        return [
            {
                id: 'record-countries',
                type: 'fill',
                paint: {
                    'fill-opacity': 0.8,
                    'fill-color': countryColor(low, high, maxCount),
                    'fill-outline-color': isDark ? '#1b1b1f' : '#ffffff',
                },
            },
        ];
    }
    return dotLayers(palette, isDark);
}

function countryColor(low, high, maxCount) {
    if (maxCount <= 1) return high;
    return ['interpolate', ['linear'], ['sqrt', ['get', 'count']], 1, low, Math.sqrt(maxCount), high];
}

const heatStopsByPoints = new WeakMap();

function getHeatStops(points) {
    if (!heatStopsByPoints.has(points)) {
        const intensities = heatIntensities(points, HEAT_ZOOMS, HEAT_RADIUS, HEAT_MERGE_RADIUS);
        heatStopsByPoints.set(
            points,
            HEAT_ZOOMS.flatMap((zoom, index) => [zoom, intensities[index]]),
        );
    }
    return heatStopsByPoints.get(points);
}

// MapLibre skips points that are too faint, so the heatmap draws merged ones with a higher weight.
function sourcesFor(mode) {
    const merge = (clusterRadius) => ({
        cluster: true,
        clusterRadius,
        clusterMaxZoom: CLUSTER_MAX_ZOOM,
    });
    if (mode === 'clusters') return {records: merge(45)};
    if (mode === 'heatmap') return {records: {}, merged: merge(HEAT_MERGE_RADIUS)};
    return {records: {}};
}

function dataFor({mode, points, countryGroups}) {
    return mode === 'countries' ? countryGroups : points;
}

// Draws the records, and crossfades when the map mode changes. Modes that were already drawn stay
// on the map, hidden, so switching back to them is quick.
export class RecordLayers {
    constructor(map) {
        this.map = map;
        this.nextId = 0;
        this.cancelReveal = () => {};
        this.reset();
    }

    // Loading a new map style removes every layer.
    reset() {
        this.cancelReveal();
        for (const {timer} of this.drawings?.values() ?? []) clearTimeout(timer);
        this.drawings = new Map();
        this.current = null;
    }

    draw(options) {
        if (this.current?.mode === options.mode) this.update(options);
        else this.switchTo(options);
    }

    update(options) {
        const {current, map} = this;
        const data = dataFor(options);
        if (current.data !== data) {
            const geoJson = toGeoJson(options.mode, options.points, options.countryGroups);
            for (const source of current.sources) map.getSource(source).setData(geoJson);
            current.data = data;
        }
        for (const {id, type, paint} of layersFor(options)) {
            for (const [property, value] of Object.entries(paint)) {
                if (OPACITY_PROPERTIES[type].includes(property)) continue;
                map.setPaintProperty(id + current.suffix, property, value);
            }
        }
    }

    switchTo(options) {
        const previous = this.current;
        this.cancelReveal();

        const existing = this.drawings.get(options.mode);
        if (existing?.data === dataFor(options)) {
            clearTimeout(existing.timer);
            existing.timer = null;
            this.current = existing;
            this.setVisible(existing, true);
            this.update(options);
        } else {
            if (existing) this.remove(existing);
            this.current = this.create(options);
            this.drawings.set(options.mode, this.current);
        }

        if (previous && !previous.isShown) this.setVisible(previous, false);
        this.revealWhenLoaded(this.current);
    }

    create(options) {
        const {map} = this;
        const {mode, points, countryGroups} = options;
        const suffix = `-${this.nextId++}`;
        const data = toGeoJson(mode, points, countryGroups);
        const sources = Object.entries(sourcesFor(mode)).map(([name, settings]) => {
            map.addSource(name + suffix, {type: 'geojson', data, ...settings});
            return name + suffix;
        });

        const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FADE_MS;
        const firstPlaceName = map
            .getStyle()
            .layers.find(({id, type}) => type === 'symbol' && !id.startsWith('record-'))?.id;
        const layers = layersFor(options).map((layer) => {
            const opacities = OPACITY_PROPERTIES[layer.type].map((property) => [
                property,
                layer.paint[property] ?? 1,
            ]);
            const paint = {...layer.paint};
            for (const [property] of opacities) {
                paint[property] = 0;
                paint[`${property}-transition`] = {duration, delay: 0};
            }
            const id = layer.id + suffix;
            const goesUnderPlaceNames = layer.type === 'heatmap' || layer.type === 'fill';
            map.addLayer(
                {...layer, id, source: (layer.source ?? 'records') + suffix, paint},
                goesUnderPlaceNames ? firstPlaceName : undefined,
            );
            return {id, opacities};
        });
        return {
            mode,
            sources,
            suffix,
            layers,
            duration,
            data: dataFor(options),
            isShown: false,
            timer: null,
        };
    }

    revealWhenLoaded(drawing) {
        const {map} = this;
        const reveal = () => {
            this.cancelReveal();
            drawing.isShown = true;
            for (const {id, opacities} of drawing.layers) {
                for (const [property, value] of opacities) map.setPaintProperty(id, property, value);
            }
            for (const other of this.drawings.values()) {
                if (other !== drawing && other.isShown) this.fadeOut(other);
            }
        };
        const revealIfLoaded = () => {
            if (drawing.sources.every((source) => map.isSourceLoaded(source))) reveal();
        };
        const timer = setTimeout(reveal, LOAD_TIMEOUT_MS);
        // A render asks for the tiles, so only the state after one counts.
        map.on('render', revealIfLoaded);
        map.triggerRepaint();
        this.cancelReveal = () => {
            clearTimeout(timer);
            map.off('render', revealIfLoaded);
            this.cancelReveal = () => {};
        };
    }

    fadeOut(drawing) {
        drawing.isShown = false;
        for (const {id, opacities} of drawing.layers) {
            for (const [property] of opacities) this.map.setPaintProperty(id, property, 0);
        }
        drawing.timer = setTimeout(() => {
            drawing.timer = null;
            this.setVisible(drawing, false);
        }, drawing.duration + 50);
    }

    setVisible({layers}, isVisible) {
        for (const {id} of layers) {
            this.map.setLayoutProperty(id, 'visibility', isVisible ? 'visible' : 'none');
        }
    }

    remove({layers, sources, timer}) {
        clearTimeout(timer);
        for (const {id} of layers) this.map.removeLayer(id);
        for (const source of sources) this.map.removeSource(source);
    }

    getSource() {
        return this.map.getSource(`records${this.current.suffix}`);
    }

    featuresAt({x, y}) {
        if (!this.current) return [];
        const {suffix} = this.current;
        const layers = CLICKABLE_LAYERS.map((id) => id + suffix).filter((id) => this.map.getLayer(id));
        const box = [
            [x - 3, y - 3],
            [x + 3, y + 3],
        ];
        return this.map.queryRenderedFeatures(box, {layers}).map(({layer, properties, geometry}) => ({
            kind: layer.id.slice(0, -suffix.length),
            properties,
            geometry,
        }));
    }
}
