import {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {LngLatBounds, Map as MapLibreMap, NavigationControl, Popup, setWorkerUrl} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// Has to come after MapLibre's styles to override them.
import './style.css';
import {ShowAllIcon} from './icons';
import {CLUSTER_MAX_ZOOM, RecordLayers} from './record_layers';
import workerCode from './generated/maplibre-worker.md';

setWorkerUrl(URL.createObjectURL(new Blob([workerCode], {type: 'text/javascript'})));

const NARROW_WIDTH = 480;

function fitToPoints(map, points, animate) {
    if (!points.length) return;
    const bounds = new LngLatBounds();
    for (const {lng, lat} of points) bounds.extend([lng, lat]);
    map.fitBounds(bounds, {padding: 60, maxZoom: 13, animate});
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
    const [{kind, properties}] = features;
    if (kind === 'record-countries') {
        return `${properties.name}: ${properties.count.toLocaleString()}`;
    }
    if (kind === 'record-clusters') return `${properties.point_count.toLocaleString()} records`;
    const others = uniqueIds(features).length - 1;
    if (!properties.label) return others > 0 ? `${others + 1} records` : null;
    return others > 0 ? `${properties.label} and ${others} more` : properties.label;
}

export function MapView({
    mode,
    points,
    maxZoom,
    countryGroups,
    styleUrl,
    palette,
    isDark,
    fitKey,
    onOpenRecords,
}) {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const layersRef = useRef(null);
    const popupRef = useRef(null);
    const latest = useRef(null);
    const fittedKey = useRef(null);
    const loadedStyle = useRef(null);
    const [styleVersion, setStyleVersion] = useState(0);
    const [zoomButtons, setZoomButtons] = useState(null);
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
        const layers = new RecordLayers(map);
        layersRef.current = layers;
        map.addControl(new NavigationControl({showCompass: false}), 'bottom-right');
        setZoomButtons(map.getContainer().querySelector('.maplibregl-ctrl-group'));
        const popup = new Popup({closeButton: false, closeOnClick: false, offset: 10});
        popupRef.current = popup;

        map.on('load', () => collapseCreditsIfNarrow(map));
        map.on('resize', () => collapseCreditsIfNarrow(map));
        map.on('style.load', () => {
            layers.reset();
            setHasFailed(false);
            setStyleVersion((version) => version + 1);
        });
        map.on('error', ({error}) => {
            console.error(error);
            if (!map.style?._loaded) setHasFailed(true);
        });
        map.on('mousemove', ({point, lngLat}) => {
            const features = layers.featuresAt(point);
            const isClickable =
                features[0]?.kind === 'record-clusters' ||
                (features.length > 0 && latest.current.onOpenRecords);
            map.getCanvas().style.cursor = isClickable ? 'pointer' : '';
            const text = features.length ? tooltipText(features) : null;
            if (text) popup.setLngLat(lngLat).setText(text).addTo(map);
            else popup.remove();
        });
        map.on('mouseout', () => popup.remove());
        map.on('click', async ({point}) => {
            const features = layers.featuresAt(point);
            if (!features.length) return;
            const {kind, properties, geometry} = features[0];
            const current = latest.current;
            if (kind === 'record-countries') {
                const group = current.countryGroups.find(
                    ({country}) => country.index === properties.index,
                );
                if (group) current.onOpenRecords?.(group.ids);
            } else if (kind === 'record-clusters') {
                popup.remove();
                const source = layers.getSource();
                const id = properties.cluster_id;
                try {
                    const zoom = await source.getClusterExpansionZoom(id);
                    if (zoom > Math.min(CLUSTER_MAX_ZOOM, map.getMaxZoom())) {
                        const leaves = await source.getClusterLeaves(id, Infinity, 0);
                        current.onOpenRecords?.(uniqueIds(leaves));
                    } else {
                        map.easeTo({center: geometry.coordinates, zoom});
                    }
                } catch (error) {
                    // The records changed while the cluster was being looked up.
                    console.warn(error);
                }
            } else {
                current.onOpenRecords?.(uniqueIds(features));
            }
        });
        return () => {
            popup.remove();
            layers.reset();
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
        layersRef.current.draw({mode, points, countryGroups, palette, isDark});
    }, [styleVersion, mode, points, countryGroups, palette, isDark]);

    useEffect(() => {
        mapRef.current?.setMaxZoom(maxZoom);
    }, [maxZoom]);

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
            {zoomButtons &&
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
                    zoomButtons,
                )}
        </div>
    );
}
