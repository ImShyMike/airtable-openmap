import {useEffect, useRef, useState} from 'react';
import {useGlobalConfig} from '@airtable/blocks/base/ui';
import {FieldType} from '@airtable/blocks/base/models';
import {DEFAULT_COLOR, isHexColor} from './colors.mjs';
import {Picker} from './picker';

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
        mode: MODES.find(({id}) => id === config.get('mode'))?.id ?? 'dots',
        mapStyle: MAP_STYLES.find(({id}) => id === config.get('mapStyle'))?.id ?? 'auto',
        canEdit: config.hasPermissionToSet(),
        save: (key, value) => config.setAsync(key, value),
    };
}

// Dragging in the color picker fires constantly, so this saves once it settles.
function ColorPicker({label, value, disabled, onChange}) {
    const [draft, setDraft] = useState(value);
    const timer = useRef(null);
    useEffect(() => setDraft(value), [value]);
    useEffect(() => () => clearTimeout(timer.current), []);

    return (
        <label className="setting">
            <span className="setting-label">{label}</span>
            <span className="setting-control color-control">
                <span className="color-preview" style={{background: draft}} />
                <span className="option-name">{draft.toUpperCase()}</span>
                <input
                    type="color"
                    value={draft}
                    disabled={disabled}
                    onChange={({target}) => {
                        const color = target.value;
                        setDraft(color);
                        clearTimeout(timer.current);
                        timer.current = setTimeout(() => onChange(color), 200);
                    }}
                />
            </span>
        </label>
    );
}

export function SettingsPanel({base, settings}) {
    const {table, view, latField, lngField, labelField, colorField, color, mapStyle, canEdit, save} =
        settings;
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
        <aside className="settings" aria-label="Settings">
            {!canEdit && <p>Only people who can edit this base can change these.</p>}
            {picker('Table', 'tableId', table, asOptions(base.tables), 'Find a table')}
            {picker('View', 'viewId', view, asOptions(table.views, 'All records'), 'Find a view')}
            {picker('Latitude', 'latFieldId', latField, asFieldOptions(table.fields), 'Find a field')}
            {picker('Longitude', 'lngFieldId', lngField, asFieldOptions(table.fields), 'Find a field')}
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
        </aside>
    );
}
