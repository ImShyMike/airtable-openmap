import {useDeferredValue, useMemo, useState} from 'react';
import {
    colorUtils,
    expandRecord,
    expandRecordList,
    initializeBlock,
    useBase,
    useColorScheme,
    useRecords,
    useSettingsButton,
} from '@airtable/blocks/base/ui';
import topology from 'world-atlas/countries-50m.json';
import {groupByCountry, loadCountries, parseCoordinate} from './geo.mjs';
import {makePalette, NO_CHOICE_COLOR} from './colors.mjs';
import {ModeIcon, SettingsIcon} from './icons';
import {MapView} from './map_view';
import {MAP_STYLES, MODES, SettingsPanel, useSettings} from './settings';
import './style.css';

const NO_GROUPS = [];
let countries = null;

function readCoordinate(record, field, limit) {
    const value = record.getCellValue(field);
    return parseCoordinate(
        typeof value === 'number' ? value : record.getCellValueAsString(field),
        limit,
    );
}

function choiceColor(choice) {
    return (choice?.color && colorUtils.getHexForColor(choice.color)) || NO_CHOICE_COLOR;
}

function RecordMap({settings, styleUrl, isDark}) {
    const {table, view, latField, lngField, labelField, colorField, color} = settings;
    // Lets the toolbar respond before a big map redraws.
    const mode = useDeferredValue(settings.mode);
    const palette = useMemo(() => makePalette(color, isDark), [color, isDark]);
    const fields = [...new Set([latField, lngField, labelField, colorField].filter(Boolean))];
    const records = useRecords(view ?? table, {fields});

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
    }, [records, latField, lngField, labelField, colorField]);

    const countryGroups = useMemo(() => {
        if (mode !== 'countries') return NO_GROUPS;
        countries ??= loadCountries(topology);
        return groupByCountry(countries, points);
    }, [mode, points]);

    const openRecords = (ids) => {
        const wanted = new Set(ids);
        const found = records.filter(({id}) => wanted.has(id));
        if (found.length === 1) expandRecord(found[0]);
        else if (found.length) expandRecordList(found);
    };

    const placed = countryGroups.reduce((total, {ids}) => total + ids.length, 0);
    const outside = mode === 'countries' ? points.length - placed : 0;
    const most = countryGroups.reduce((max, {ids}) => Math.max(max, ids.length), 0);
    const choices = colorField && mode !== 'countries' ? (colorField.options?.choices ?? []) : [];

    return (
        <>
            <MapView
                mode={mode}
                points={points}
                countryGroups={countryGroups}
                styleUrl={styleUrl}
                palette={palette}
                isDark={isDark}
                fitKey={[table.id, view?.id, latField.id, lngField.id].join()}
                onOpenRecords={openRecords}
            />
            <div className="notes">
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
                {outside > 0 && <p>{outside.toLocaleString()} not in any country</p>}
                {skippedIds.length > 0 && (
                    <button type="button" onClick={() => openRecords(skippedIds)}>
                        {skippedIds.length.toLocaleString()} without a valid location
                    </button>
                )}
            </div>
        </>
    );
}

function App() {
    const base = useBase();
    const settings = useSettings(base);
    const {colorScheme} = useColorScheme();
    const {latField, lngField, mode, mapStyle, canEdit, save} = settings;
    const isReady = Boolean(latField && lngField);
    const [isOpen, setIsOpen] = useState(!isReady);
    useSettingsButton(() => setIsOpen((open) => !open));

    const styleId = mapStyle === 'auto' ? colorScheme : mapStyle;
    const styleUrl = MAP_STYLES.find(({id}) => id === styleId).url;

    const {color, tint, shade} = makePalette(settings.color, false);

    return (
        <div
            className={`app ${colorScheme}`}
            style={{'--accent': color, '--accent-tint': tint, '--accent-shade': shade}}
        >
            <main>
                {isReady ? (
                    <RecordMap
                        key={settings.table.id}
                        settings={settings}
                        styleUrl={styleUrl}
                        isDark={styleId === 'dark'}
                    />
                ) : (
                    <p className="empty">Pick the latitude and longitude fields to see your map.</p>
                )}
                <div className="toolbar">
                    <div className="modes" role="group" aria-label="Map type">
                        <span
                            className="modes-highlight"
                            style={{'--index': MODES.findIndex(({id}) => id === mode)}}
                        />
                        {MODES.map(({id, name}) => (
                            <button
                                key={id}
                                type="button"
                                title={name}
                                aria-label={name}
                                aria-pressed={mode === id}
                                disabled={!canEdit}
                                onClick={() => save('mode', id)}
                            >
                                <ModeIcon mode={id} />
                                <span>{name}</span>
                            </button>
                        ))}
                    </div>
                    <button
                        type="button"
                        className="settings-toggle"
                        title="Settings"
                        aria-label="Settings"
                        aria-expanded={isOpen}
                        onClick={() => setIsOpen(!isOpen)}
                    >
                        <SettingsIcon />
                    </button>
                </div>
            </main>
            {isOpen && <SettingsPanel base={base} settings={settings} />}
        </div>
    );
}

initializeBlock(() => <App />);
