import {useCallback, useDeferredValue, useLayoutEffect, useMemo} from 'react';
import topology from 'world-atlas/countries-50m.json';
import {makePalette, NO_CHOICE_COLOR} from './colors.mjs';
import {groupByCountry, loadCountries, parseCoordinate} from './geo.mjs';
import {MapView} from './map_view';
import {resolveMode} from './options';
import {blurLocations, maxZoomFor} from './precision.mjs';

const NO_GROUPS = [];
const groupsByPoints = new WeakMap();
let countries = null;

// Remembered per set of points, so going back to the countries map is instant.
function getCountryGroups(points) {
    if (!groupsByPoints.has(points)) {
        countries ??= loadCountries(topology);
        groupsByPoints.set(points, groupByCountry(countries, points));
    }
    return groupsByPoints.get(points);
}

function readCoordinate(record, field, limit) {
    const value = record.getCellValue(field);
    return parseCoordinate(
        typeof value === 'number' ? value : record.getCellValueAsString(field),
        limit,
    );
}

// Works in both kinds of extension, so it must not import from @airtable/blocks.
export function RecordMap({
    records,
    settings,
    styleUrl,
    isDark,
    fitKey,
    colorUtils,
    notice,
    onRecordCount,
    onOpenRecords,
}) {
    const {latField, lngField, labelField, colorField, color} = settings;
    const {detailKm, limitsZoom, opensRecords} = settings;
    // Lets the toolbar respond before a big map redraws.
    const mode = useDeferredValue(resolveMode(settings.mode, records.length));
    useLayoutEffect(() => onRecordCount(records.length), [records.length, onRecordCount]);
    const palette = useMemo(() => makePalette(color, isDark), [color, isDark]);
    const choiceColor = useCallback(
        (choice) =>
            (choice?.color && colorUtils.getHexForColor(choice.color)) || NO_CHOICE_COLOR,
        [colorUtils],
    );

    const {points, skippedIds} = useMemo(() => {
        const points = [];
        const skippedIds = [];
        for (const record of records) {
            const lat = readCoordinate(record, latField, 90);
            const lng = readCoordinate(record, lngField, 180);
            if (lat === null || lng === null) {
                skippedIds.push(record.id);
                continue;
            }
            points.push({
                id: record.id,
                lat,
                lng,
                label: labelField ? record.getCellValueAsString(labelField) : '',
                color: colorField ? choiceColor(record.getCellValue(colorField)) : null,
            });
        }
        return {points, skippedIds};
    }, [records, latField, lngField, labelField, colorField, choiceColor]);

    const shownPoints = useMemo(() => blurLocations(points, detailKm), [points, detailKm]);

    const countryGroups = mode === 'countries' ? getCountryGroups(points) : NO_GROUPS;

    const openRecords = (ids) => {
        const wanted = new Set(ids);
        const found = records.filter(({id}) => wanted.has(id));
        if (found.length) onOpenRecords(found);
    };

    const skippedText = `${skippedIds.length.toLocaleString()} without a valid location`;
    const placed = countryGroups.reduce((total, {ids}) => total + ids.length, 0);
    const outside = mode === 'countries' ? points.length - placed : 0;
    const most = countryGroups.reduce((max, {ids}) => Math.max(max, ids.length), 0);
    const choices = colorField && mode !== 'countries' ? (colorField.options?.choices ?? []) : [];

    return (
        <>
            <MapView
                mode={mode}
                points={shownPoints}
                maxZoom={limitsZoom ? maxZoomFor(detailKm) : null}
                countryGroups={countryGroups}
                styleUrl={styleUrl}
                palette={palette}
                isDark={isDark}
                fitKey={fitKey}
                onOpenRecords={opensRecords ? openRecords : null}
            />
            <div className="notes">
                {notice && <p>{notice}</p>}
                {choices.length > 0 && (
                    <ul className="legend">
                        {choices.map((choice) => (
                            <li key={choice.id}>
                                <span
                                    className="swatch"
                                    style={{background: choiceColor(choice)}}
                                />
                                {choice.name}
                            </li>
                        ))}
                    </ul>
                )}
                {most > 1 && (
                    <div className="scale">
                        <span>1</span>
                        <span
                            className="ramp"
                            style={{
                                background: `linear-gradient(to right, ${palette.low}, ${palette.high})`,
                            }}
                        />
                        <span>{most.toLocaleString()}</span>
                    </div>
                )}
                {outside > 0 && <p className="pill">{outside.toLocaleString()} not in any country</p>}
                {skippedIds.length > 0 &&
                    (opensRecords ? (
                        <button
                            type="button"
                            className="pill"
                            onClick={() => openRecords(skippedIds)}
                        >
                            {skippedText}
                        </button>
                    ) : (
                        <p className="pill">{skippedText}</p>
                    ))}
            </div>
        </>
    );
}
