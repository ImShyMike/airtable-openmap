import {useEffect, useRef, useState} from 'react';
import {useGlobalConfig} from '@airtable/blocks/base/ui';
import {FieldType} from '@airtable/blocks/base/models';
import {DEFAULT_COLOR, isHexColor} from './colors.mjs';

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

function Select({label, value, options, placeholder, disabled, onChange}) {
    return (
        <label className="setting">
            <span>{label}</span>
            <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
                {placeholder && (
                    <option value="" disabled={placeholder.disabled}>
                        {placeholder.name}
                    </option>
                )}
                {options.map(({id, name}) => (
                    <option key={id} value={id}>
                        {name}
                    </option>
                ))}
            </select>
        </label>
    );
}

// Dragging in the color picker fires constantly, so this saves once it settles.
function ColorPicker({label, value, disabled, onChange}) {
    const [draft, setDraft] = useState(value);
    const timer = useRef(null);
    useEffect(() => setDraft(value), [value]);
    useEffect(() => () => clearTimeout(timer.current), []);

    return (
        <label className="setting">
            <span>{label}</span>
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
        </label>
    );
}

export function SettingsPanel({base, settings}) {
    const {table, view, latField, lngField, labelField, colorField, color, mapStyle, canEdit, save} =
        settings;
    const pickField = {name: 'Pick a field', disabled: true};
    const selectFields = table.fields.filter(({type}) => type === FieldType.SINGLE_SELECT);
    const select = (label, key, current, options, placeholder) => (
        <Select
            label={label}
            value={current?.id ?? ''}
            options={options}
            placeholder={placeholder}
            disabled={!canEdit}
            onChange={(value) => save(key, value)}
        />
    );

    return (
        <aside className="settings" aria-label="Settings">
            {!canEdit && <p>Only people who can edit this base can change these.</p>}
            {select('Table', 'tableId', table, base.tables)}
            {select('View', 'viewId', view, table.views, {name: 'All records'})}
            {select('Latitude', 'latFieldId', latField, table.fields, pickField)}
            {select('Longitude', 'lngFieldId', lngField, table.fields, pickField)}
            {select('Label', 'labelFieldId', labelField, table.fields, {name: 'None'})}
            <ColorPicker
                label="Color"
                value={color}
                disabled={!canEdit}
                onChange={(value) => save('color', value)}
            />
            {select('Color by', 'colorFieldId', colorField, selectFields, {name: 'None'})}
            {select('Map style', 'mapStyle', {id: mapStyle}, MAP_STYLES)}
        </aside>
    );
}
