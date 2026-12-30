import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {LngLatBounds, Map as MapLibreMap, NavigationControl, Popup, setWorkerUrl} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {findRepeatedLabels, heatIntensity} from './geo.mjs';
import {ShowAllIcon} from './icons';
import workerCode from './generated/maplibre-worker.md';

setWorkerUrl(URL.createObjectURL(new Blob([workerCode], {type: 'text/javascript'})));

const FONT = ['Noto Sans Regular'];
const CLUSTER_MAX_ZOOM = 17;
const HEAT_RADIUS = 28;
const SOURCE = 'records';
const NARROW_WIDTH = 480;
const CLICKABLE_LAYERS = ['record-dots', 'record-clusters', 'record-countries'];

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
    const shared = {source: SOURCE, minzoom, ...(filter ? {filter} : null)};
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
                source: SOURCE,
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
                source: SOURCE,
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
                source: SOURCE,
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
                source: SOURCE,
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

function drawRecords(map, {mode, points, countryGroups, palette, isDark}) {
    for (const {id} of map.getStyle().layers) {
        if (id.startsWith('record-')) map.removeLayer(id);
    }
    if (map.getSource(SOURCE)) map.removeSource(SOURCE);

    map.addSource(SOURCE, {
        type: 'geojson',
        data: toGeoJson(mode, points, countryGroups),
        ...(mode === 'clusters'
            ? {cluster: true, clusterRadius: 45, clusterMaxZoom: CLUSTER_MAX_ZOOM}
            : null),
    });
    const firstPlaceName = map.getStyle().layers.find(({type}) => type === 'symbol')?.id;
    for (const layer of layersFor({mode, palette, isDark, points, countryGroups})) {
        const goesUnderPlaceNames = layer.type === 'heatmap' || layer.type === 'fill';
        map.addLayer(layer, goesUnderPlaceNames ? firstPlaceName : undefined);
    }
}

function fitToPoints(map, points, animate) {
    if (!points.length) return;
    const bounds = new LngLatBounds();
    for (const {lng, lat} of points) bounds.extend([lng, lat]);
    map.fitBounds(bounds, {padding: 60, maxZoom: 13, animate});
}

function featuresAt(map, {x, y}) {
    const layers = CLICKABLE_LAYERS.filter((id) => map.getLayer(id));
    if (!layers.length) return [];
    return map.queryRenderedFeatures(
        [
            [x - 3, y - 3],
            [x + 3, y + 3],
        ],
        {layers},
    );
}

function collapseCreditsIfNarrow(map) {
    const container = map.getContainer();
    if (container.clientWidth > NARROW_WIDTH) return;
    container
        .querySelector('.maplibregl-ctrl-attrib')
        ?.classList.remove('maplibregl-compact-show');
}

function uniqueIds(features) {
    return [...new Set(features.map(({properties}) => properties.id).filter(Boolean))];
}

function tooltipText(features) {
    const [{layer, properties}] = features;
    if (layer.id === 'record-countries') {
        return `${properties.name}: ${properties.count.toLocaleString()}`;
    }
    if (layer.id === 'record-clusters') return `${properties.point_count.toLocaleString()} records`;
    const others = uniqueIds(features).length - 1;
    const name = properties.label || 'Unnamed record';
    return others > 0 ? `${name} and ${others} more` : name;
}

export function MapView({
    mode,
    points,
    countryGroups,
    styleUrl,
    palette,
    isDark,
    fitKey,
    onOpenRecords,
}) {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const popupRef = useRef(null);
    const latest = useRef(null);
    const fittedKey = useRef(null);
    const loadedStyle = useRef(null);
    const [styleVersion, setStyleVersion] = useState(0);
    const [showAllSlot, setShowAllSlot] = useState(null);
    const [hasFailed, setHasFailed] = useState(false);

    useEffect(() => {
        latest.current = {points, countryGroups, onOpenRecords};
    });

    useEffect(() => {
        let map;
        try {
            map = new MapLibreMap({
                container: containerRef.current,
                center: [0, 25],
                zoom: 1,
                attributionControl: {compact: true},
            });
        } catch (error) {
            console.error(error);
            setHasFailed(true);
            return undefined;
        }
        mapRef.current = map;
        map.addControl(new NavigationControl({showCompass: false}), 'bottom-right');
        const slot = document.createElement('div');
        slot.className = 'maplibregl-ctrl maplibregl-ctrl-group';
        map.addControl({onAdd: () => slot, onRemove: () => slot.remove()}, 'bottom-right');
        setShowAllSlot(slot);
        const popup = new Popup({closeButton: false, closeOnClick: false, offset: 10});
        popupRef.current = popup;

        map.on('load', () => collapseCreditsIfNarrow(map));
        map.on('resize', () => collapseCreditsIfNarrow(map));
        map.on('style.load', () => {
            setHasFailed(false);
            setStyleVersion((version) => version + 1);
        });
        map.on('error', ({error}) => {
            console.error(error);
            if (!map.style?._loaded) setHasFailed(true);
        });
        map.on('mousemove', ({point, lngLat}) => {
            const features = featuresAt(map, point);
            map.getCanvas().style.cursor = features.length ? 'pointer' : '';
            if (features.length) popup.setLngLat(lngLat).setText(tooltipText(features)).addTo(map);
            else popup.remove();
        });
        map.on('mouseout', () => popup.remove());
        map.on('click', async ({point}) => {
            const features = featuresAt(map, point);
            if (!features.length) return;
            const {layer, properties, geometry} = features[0];
            const current = latest.current;
            if (layer.id === 'record-countries') {
                const group = current.countryGroups.find(
                    ({country}) => country.index === properties.index,
                );
                if (group) current.onOpenRecords(group.ids);
            } else if (layer.id === 'record-clusters') {
                popup.remove();
                const source = map.getSource(SOURCE);
                const id = properties.cluster_id;
                try {
                    const zoom = await source.getClusterExpansionZoom(id);
                    if (zoom > CLUSTER_MAX_ZOOM) {
                        const leaves = await source.getClusterLeaves(id, Infinity, 0);
                        current.onOpenRecords(uniqueIds(leaves));
                    } else {
                        map.easeTo({center: geometry.coordinates, zoom});
                    }
                } catch (error) {
                    // The records changed while the cluster was being looked up.
                    console.warn(error);
                }
            } else {
                current.onOpenRecords(uniqueIds(features));
            }
        });
        return () => {
            popup.remove();
            map.remove();
            mapRef.current = null;
            loadedStyle.current = null;
        };
    }, []);

    useEffect(() => {
        if (!mapRef.current || loadedStyle.current === styleUrl) return;
        loadedStyle.current = styleUrl;
        mapRef.current.setStyle(styleUrl, {diff: false});
    }, [styleUrl]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map || !styleVersion || !map.style?._loaded) return;
        popupRef.current.remove();
        drawRecords(map, {mode, points, countryGroups, palette, isDark});
    }, [styleVersion, mode, points, countryGroups, palette, isDark]);

    useEffect(() => {
        const map = mapRef.current;
        if (!map || !points.length || fittedKey.current === fitKey) return;
        fitToPoints(map, points, false);
        fittedKey.current = fitKey;
    }, [fitKey, points]);

    return (
        <div className="map">
            <div ref={containerRef} className="map-canvas" />
            {hasFailed && (
                <p className="map-error" role="alert">
                    The map didn’t load. Check your connection, then reload the extension.
                </p>
            )}
            {showAllSlot &&
                points.length > 0 &&
                createPortal(
                    <button
                        type="button"
                        className="show-all"
                        title="Show all"
                        aria-label="Show all"
                        onClick={() => fitToPoints(mapRef.current, points, true)}
                    >
                        <ShowAllIcon />
                    </button>,
                    showAllSlot,
                )}
        </div>
    );
}
