import {findRepeatedLabels, heatIntensity} from './geo.mjs';

export const CLUSTER_MAX_ZOOM = 17;
const FONT = ['Noto Sans Regular'];
const HEAT_RADIUS = 28;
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
                paint: {
                    'heatmap-radius': HEAT_RADIUS,
                    'heatmap-intensity': [
                        'interpolate',
                        ['linear'],
                        ['zoom'],
                        ...[0, 2, 4, 6, 8, 10, 12, 14].flatMap((zoom) => [
                            zoom,
                            heatIntensity(points, zoom, HEAT_RADIUS),
                        ]),
                    ],
                    'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.85, 14, 0.35],
                    'heatmap-color': [
                        'interpolate',
                        ['linear'],
                        ['heatmap-density'],
                        0,
                        clear,
                        0.15,
                        low,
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

// Draws the records, and crossfades when the map mode changes.
export class RecordLayers {
    constructor(map) {
        this.map = map;
        this.current = null;
        this.fading = new Set();
        this.nextId = 0;
        this.cancelReveal = () => {};
    }

    // Loading a new map style removes every layer.
    reset() {
        this.cancelReveal();
        for (const drawing of this.fading) clearTimeout(drawing.timer);
        this.fading.clear();
        this.current = null;
    }

    draw(options) {
        if (this.current?.mode === options.mode) this.update(options);
        else this.replace(options);
    }

    update(options) {
        const {source, suffix} = this.current;
        const {mode, points, countryGroups} = options;
        this.map.getSource(source).setData(toGeoJson(mode, points, countryGroups));
        for (const {id, type, paint} of layersFor(options)) {
            for (const [property, value] of Object.entries(paint)) {
                if (OPACITY_PROPERTIES[type].includes(property)) continue;
                this.map.setPaintProperty(id + suffix, property, value);
            }
        }
    }

    replace(options) {
        const {map} = this;
        const {mode, points, countryGroups} = options;
        const previous = this.current;
        this.cancelReveal();

        const suffix = `-${this.nextId++}`;
        const source = `records${suffix}`;
        map.addSource(source, {
            type: 'geojson',
            data: toGeoJson(mode, points, countryGroups),
            ...(mode === 'clusters'
                ? {cluster: true, clusterRadius: 45, clusterMaxZoom: CLUSTER_MAX_ZOOM}
                : null),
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
                {...layer, id, source, paint},
                goesUnderPlaceNames ? firstPlaceName : undefined,
            );
            return {id, opacities};
        });

        const drawing = {mode, source, suffix, layers, duration, isShown: false};
        this.current = drawing;
        if (previous && !previous.isShown) this.remove(previous);
        else if (previous) this.fading.add(previous);
        this.revealWhenLoaded(drawing);
    }

    revealWhenLoaded(drawing) {
        const {map} = this;
        const reveal = () => {
            this.cancelReveal();
            drawing.isShown = true;
            for (const {id, opacities} of drawing.layers) {
                for (const [property, value] of opacities) map.setPaintProperty(id, property, value);
            }
            for (const old of this.fading) this.fadeOut(old);
        };
        const onSourceData = ({sourceId}) => {
            if (sourceId === drawing.source && map.isSourceLoaded(sourceId)) reveal();
        };
        const timer = setTimeout(reveal, LOAD_TIMEOUT_MS);
        map.on('sourcedata', onSourceData);
        this.cancelReveal = () => {
            clearTimeout(timer);
            map.off('sourcedata', onSourceData);
            this.cancelReveal = () => {};
        };
    }

    fadeOut(drawing) {
        if (drawing.timer) return;
        for (const {id, opacities} of drawing.layers) {
            for (const [property] of opacities) this.map.setPaintProperty(id, property, 0);
        }
        drawing.timer = setTimeout(() => {
            this.fading.delete(drawing);
            this.remove(drawing);
        }, drawing.duration + 50);
    }

    remove({layers, source}) {
        for (const {id} of layers) this.map.removeLayer(id);
        this.map.removeSource(source);
    }

    getSource() {
        return this.map.getSource(this.current.source);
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
