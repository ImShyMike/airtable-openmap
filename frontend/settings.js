import {useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {useGlobalConfig} from '@airtable/blocks/base/ui';
import {FieldType} from '@airtable/blocks/base/models';
import {DEFAULT_COLOR, isHexColor, parseHexColor} from './colors.mjs';
import {DistanceField, Switch} from './controls';
import {CloseIcon, SettingsIcon} from './icons';
import {Picker} from './picker';
import {DEFAULT_CUSTOM_KM, DETAIL_LEVELS, parseDistance} from './precision.mjs';

export const MODES = [
    {id: 'dots', name: 'Dots'},
    {id: 'clusters', name: 'Clusters'},
    {id: 'heatmap', name: 'Heatmap'},
    {id: 'countries', name: 'Countries'},
];

export const MAP_STYLES = [
    {id: 'auto', name: 'Match Airtable'},
    {id: 'light', name: 'Light', url: 'https://tiles.openfreemap.org/styles/positron'},
    {id: 'dark', name: 'Dark', url: 'https://tiles.openfreemap.org/styles/dark'},
    {id: 'streets', name: 'Streets', url: 'https://tiles.openfreemap.org/styles/liberty'},
];

const NONE = '';

function guessField(table, pattern) {
    return table.fields.find(({name}) => pattern.test(name.trim())) ?? null;
}
const guessLat = (table) => guessField(table, /^lat(itude)?\b/i) ?? guessField(table, /\blat(itude)?\b/i);
const guessLng = (table) =>
    guessField(table, /^(lng|lon|long|longitude)\b/i) ??
    guessField(table, /\b(lng|lon|long|longitude)\b/i);

export function useSettings(base) {
    const config = useGlobalConfig();
    const fieldIn = (table, key) => {
        const id = config.get(key);
        return typeof id === 'string' && id ? table.getFieldByIdIfExists(id) : null;
    };

    const table =
        base.getTableByIdIfExists(String(config.get('tableId') ?? '')) ??
        base.tables.find((candidate) => guessLat(candidate) && guessLng(candidate)) ??
        base.tables[0];
    const colorField = fieldIn(table, 'colorFieldId');
    const detail = DETAIL_LEVELS.find(({id}) => id === config.get('detail')) ?? DETAIL_LEVELS[0];

    return {
        table,
        view: table.getViewByIdIfExists(String(config.get('viewId') ?? '')),
        latField: fieldIn(table, 'latFieldId') ?? guessLat(table),
        lngField: fieldIn(table, 'lngFieldId') ?? guessLng(table),
        labelField:
            config.get('labelFieldId') === NONE
                ? null
                : (fieldIn(table, 'labelFieldId') ?? table.primaryField),
        colorField: colorField?.type === FieldType.SINGLE_SELECT ? colorField : null,
        color: isHexColor(config.get('color')) ? config.get('color') : DEFAULT_COLOR,
        detail: detail.id,
        detailKm: detail.km ?? parseDistance(config.get('customKm')) ?? DEFAULT_CUSTOM_KM,
        limitsZoom: config.get('limitsZoom') !== false,
        opensRecords: config.get('opensRecords') !== false,
        mode: MODES.find(({id}) => id === config.get('mode'))?.id ?? 'dots',
        mapStyle: MAP_STYLES.find(({id}) => id === config.get('mapStyle'))?.id ?? 'auto',
        canEdit: config.hasPermissionToSet(),
        save: (key, value) => config.setAsync(key, value),
    };
}

function ColorPicker({label, value, disabled, onChange}) {
    const labelId = useId();
    const [draft, setDraft] = useState(value);
    const [text, setText] = useState(value.toUpperCase());
    const timer = useRef(null);
    useEffect(() => {
        setDraft(value);
        setText(value.toUpperCase());
    }, [value]);
    useEffect(() => () => clearTimeout(timer.current), []);

    const save = (color) => {
        clearTimeout(timer.current);
        setDraft(color);
        if (color !== value) onChange(color);
    };
    const finishTyping = () => {
        const color = parseHexColor(text) ?? draft;
        setText(color.toUpperCase());
        save(color);
    };

    return (
        <div className="setting">
            <span id={labelId} className="setting-label">
                {label}
            </span>
            <div className="setting-control text-control color-control">
                <span className="color-swatch" style={{background: draft}}>
                    <input
                        type="color"
                        title="Pick a color"
                        aria-label="Pick a color"
                        value={draft}
                        disabled={disabled}
                        onChange={({target}) => {
                            // Dragging fires constantly, so this saves once it settles.
                            const color = target.value;
                            setDraft(color);
                            setText(color.toUpperCase());
                            clearTimeout(timer.current);
                            timer.current = setTimeout(() => onChange(color), 200);
                        }}
                    />
                </span>
                <input
                    type="text"
                    className="text-input"
                    aria-labelledby={labelId}
                    autoComplete="off"
                    spellCheck="false"
                    value={text}
                    disabled={disabled}
                    onFocus={({target}) => target.select()}
                    onChange={({target}) => {
                        setText(target.value);
                        // Short codes wait for Enter, since they could be half of a longer one.
                        const color = parseHexColor(target.value);
                        if (color && target.value.trim().length >= 6) save(color);
                    }}
                    onBlur={finishTyping}
                    onKeyDown={(event) => {
                        const {key} = event;
                        if (key === 'Enter') finishTyping();
                        if (key === 'Escape' && text !== draft.toUpperCase()) {
                            event.stopPropagation();
                            setText(draft.toUpperCase());
                        }
                    }}
                />
            </div>
        </div>
    );
}

export function SettingsPanel({base, settings, isOpen, onToggle}) {
    const toggleRef = useRef(null);
    const bodyRef = useRef(null);
    const [bodyHeight, setBodyHeight] = useState(0);
    useLayoutEffect(() => {
        const update = () => setBodyHeight(bodyRef.current.offsetHeight);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(bodyRef.current);
        return () => observer.disconnect();
    }, []);

    const {
        table,
        view,
        latField,
        lngField,
        labelField,
        detail,
        detailKm,
        limitsZoom,
        colorField,
        color,
        mapStyle,
        opensRecords,
        canEdit,
        save,
    } = settings;
    const selectFields = table.fields.filter(({type}) => type === FieldType.SINGLE_SELECT);
    const asOptions = (models, emptyName) => [
        ...(emptyName ? [{id: NONE, name: emptyName}] : []),
        ...models.map(({id, name}) => ({id, name})),
    ];
    const asFieldOptions = (fields, emptyName) => [
        ...asOptions([], emptyName),
        ...fields.map(({id, name, type}) => ({id, name, type})),
    ];
    const picker = (label, key, current, options, searchHint) => (
        <Picker
            label={label}
            value={current?.id ?? NONE}
            options={options}
            placeholder="Pick a field"
            searchHint={searchHint}
            disabled={!canEdit}
            onChange={(value) => save(key, value)}
        />
    );

    return (
        <aside
            className={isOpen ? 'settings open' : 'settings'}
            aria-label="Settings"
            style={{'--body-height': `${bodyHeight}px`}}
            onKeyDown={({key}) => {
                if (key !== 'Escape' || !isOpen) return;
                toggleRef.current.focus();
                onToggle();
            }}
        >
            <button
                ref={toggleRef}
                type="button"
                className="settings-toggle"
                title={isOpen ? 'Close' : 'Settings'}
                aria-label={isOpen ? 'Close settings' : 'Settings'}
                aria-expanded={isOpen}
                onClick={onToggle}
            >
                <SettingsIcon />
                <CloseIcon />
            </button>
            <div className="settings-content">
                <h2>Settings</h2>
                <div className="settings-scroll">
                    <div ref={bodyRef} className="settings-body">
                        {!canEdit && <p>Only people who can edit this base can change these.</p>}
                        {picker('Table', 'tableId', table, asOptions(base.tables), 'Find a table')}
                        {picker('View', 'viewId', view, asOptions(table.views, 'All records'), 'Find a view')}
                        {picker('Latitude', 'latFieldId', latField, asFieldOptions(table.fields), 'Find a field')}
                        {picker('Longitude', 'lngFieldId', lngField, asFieldOptions(table.fields), 'Find a field')}
                        {picker('Location detail', 'detail', {id: detail}, DETAIL_LEVELS)}
                        {detail === 'custom' && (
                            <DistanceField
                                label="Distance"
                                value={detailKm}
                                disabled={!canEdit}
                                onChange={(value) => save('customKm', value)}
                            />
                        )}
                        {detail !== 'exact' && (
                            <Switch
                                label="Limit zoom"
                                isOn={limitsZoom}
                                disabled={!canEdit}
                                onChange={(value) => save('limitsZoom', value)}
                            />
                        )}
                        {picker(
                            'Label',
                            'labelFieldId',
                            labelField,
                            asFieldOptions(table.fields, 'None'),
                            'Find a field',
                        )}
                        <ColorPicker
                            label="Color"
                            value={color}
                            disabled={!canEdit}
                            onChange={(value) => save('color', value)}
                        />
                        {picker(
                            'Color by',
                            'colorFieldId',
                            colorField,
                            asFieldOptions(selectFields, 'None'),
                            'Find a field',
                        )}
                        {picker('Map style', 'mapStyle', {id: mapStyle}, MAP_STYLES)}
                        <Switch
                            label="Open records on click"
                            isOn={opensRecords}
                            disabled={!canEdit}
                            onChange={(value) => save('opensRecords', value)}
                        />
                    </div>
                </div>
            </div>
        </aside>
    );
}
