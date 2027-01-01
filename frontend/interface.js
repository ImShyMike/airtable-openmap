import {useEffect, useState} from 'react';
import {FieldType} from '@airtable/blocks/interface/models';
import {
    colorUtils,
    expandRecord,
    initializeBlock,
    useColorScheme,
    useDefineCustomProperties,
    useRecords,
    useRunInfo,
} from '@airtable/blocks/interface/ui';
import {DEFAULT_COLOR, parseHexColor} from './colors.mjs';
import {MapFrame} from './map_frame';
import {guessLat, guessLng, MAP_STYLES, MODE_SETTINGS, uniqueFields} from './options';
import {DEFAULT_CUSTOM_KM, DETAIL_LEVELS, parseDistance} from './precision.mjs';
import {RecordList} from './record_list';
import {RecordMap} from './record_map';

const asValues = (options) => options.map(({id, name}) => ({value: id, label: name}));
const isSingleSelect = ({config}) => config.type === FieldType.SINGLE_SELECT;

function defineSettings(base, define) {
    const table = define({
        type: 'table',
        key: 'table',
        label: 'Table',
        defaultValue: base.tables[0],
    });
    const field = (key, label, options) => define({type: 'field', key, label, table, ...options});
    const toggle = (key, label, defaultValue = true) =>
        define({type: 'boolean', key, label, defaultValue});
    const choice = (key, label, options) =>
        define({
            type: 'enum',
            key,
            label,
            possibleValues: asValues(options),
            defaultValue: options[0].id,
        });

    const latField = field('lat', 'Latitude', {
        defaultValue: (table && guessLat(table)) ?? undefined,
    });
    const lngField = field('lng', 'Longitude', {
        defaultValue: (table && guessLng(table)) ?? undefined,
    });
    const nameField = field('label', 'Label', {defaultValue: table?.primaryField});
    const showsLabels = toggle('showLabels', 'Show labels');
    const colorField = field('colorBy', 'Color by', {shouldFieldBeAllowed: isSingleSelect});
    const color = define({
        type: 'string',
        key: 'color',
        label: 'Color',
        defaultValue: DEFAULT_COLOR,
    });
    const mode = choice('mode', 'Map type', MODE_SETTINGS);
    const locksMode = toggle('locksMode', 'Lock map type', false);
    const mapStyle = choice('mapStyle', 'Map style', MAP_STYLES);

    const detail = choice('detail', 'Location detail', DETAIL_LEVELS);
    const customKm =
        detail === 'custom'
            ? define({
                  type: 'string',
                  key: 'customKm',
                  label: 'Distance (km)',
                  defaultValue: String(DEFAULT_CUSTOM_KM),
              })
            : null;
    const limitsZoom = detail === 'exact' ? false : toggle('limitsZoom', 'Limit zoom');
    const opensRecords = toggle('opensRecords', 'Open records on click');

    return {
        table,
        latField,
        lngField,
        nameField,
        labelField: showsLabels ? nameField : null,
        colorField,
        color: parseHexColor(color) ?? DEFAULT_COLOR,
        mode,
        locksMode,
        mapStyle,
        detailKm:
            DETAIL_LEVELS.find(({id}) => id === detail).km ??
            parseDistance(customKm) ??
            DEFAULT_CUSTOM_KM,
        limitsZoom,
        opensRecords,
    };
}

function InterfaceMap({settings, mapProps, isEditing}) {
    const {table, latField, lngField, nameField, labelField, colorField} = settings;
    const canOpenRecords = table.hasPermissionToExpandRecords();
    const opensRecords = settings.opensRecords && canOpenRecords;
    const fields = uniqueFields([
        latField,
        lngField,
        opensRecords ? nameField : labelField,
        colorField,
    ]);
    const records = useRecords(table, {fields});
    const [listedIds, setListedIds] = useState(null);
    const listed = listedIds && records.filter(({id}) => listedIds.has(id));

    return (
        <>
            <RecordMap
                {...mapProps}
                records={records}
                settings={{...settings, opensRecords}}
                fitKey={[table.id, latField.id, lngField.id].join()}
                colorUtils={colorUtils}
                notice={
                    isEditing && settings.opensRecords && !canOpenRecords
                        ? 'To open records, turn on record details for this table in the properties panel.'
                        : null
                }
                onOpenRecords={(opened) => {
                    if (opened.length === 1) {
                        setListedIds(null);
                        expandRecord(opened[0]);
                    } else {
                        setListedIds(new Set(opened.map(({id}) => id)));
                    }
                }}
            />
            {opensRecords && listed?.length > 0 && (
                <RecordList
                    records={listed}
                    nameField={nameField}
                    onOpen={expandRecord}
                    onClose={() => setListedIds(null)}
                />
            )}
        </>
    );
}

function emptyTextFor({table, latField, lngField}, isEditing) {
    if (table && latField && lngField) return null;
    if (!isEditing) return 'This map isn’t set up yet.';
    return 'Pick the latitude and longitude fields in the properties panel to see your map.';
}

function App() {
    const {value, errorState} = useDefineCustomProperties(defineSettings);
    const {colorScheme} = useColorScheme();
    const {isPageElementInEditMode} = useRunInfo();
    const [pickedMode, setPickedMode] = useState(null);
    useEffect(() => setPickedMode(null), [value.mode]);

    if (errorState) console.error(errorState.error);
    const settings = {...value, mode: (!value.locksMode && pickedMode) || value.mode};

    return (
        <MapFrame
            settings={settings}
            colorScheme={colorScheme}
            emptyText={emptyTextFor(settings, isPageElementInEditMode)}
            modePicker={value.locksMode ? null : {onChange: setPickedMode}}
            renderMap={(mapProps) => (
                <InterfaceMap
                    key={settings.table.id}
                    settings={settings}
                    mapProps={mapProps}
                    isEditing={isPageElementInEditMode}
                />
            )}
        />
    );
}

initializeBlock({interface: () => <App />});
