import {useState} from 'react';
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
import {MapFrame} from './map_frame';
import {uniqueFields} from './options';
import {RecordMap} from './record_map';
import {SettingsPanel, useSettings} from './settings';

const SETTINGS_BUTTON_SPACE = 44;

function openRecords(records) {
    if (records.length === 1) expandRecord(records[0]);
    else expandRecordList(records);
}

function BaseMap({settings, mapStyle}) {
    const {table, view, latField, lngField, labelField, colorField} = settings;
    const fields = uniqueFields([latField, lngField, labelField, colorField]);
    const records = useRecords(view ?? table, {fields});
    return (
        <RecordMap
            {...mapStyle}
            records={records}
            settings={settings}
            fitKey={[table.id, view?.id, latField.id, lngField.id].join()}
            colorUtils={colorUtils}
            onOpenRecords={openRecords}
        />
    );
}

function App() {
    const base = useBase();
    const settings = useSettings(base);
    const {colorScheme} = useColorScheme();
    const {latField, lngField, canEdit, save} = settings;
    const isReady = Boolean(latField && lngField);
    const [isOpen, setIsOpen] = useState(!isReady);
    useSettingsButton(() => setIsOpen((open) => !open));

    return (
        <MapFrame
            settings={settings}
            colorScheme={colorScheme}
            emptyText={isReady ? null : 'Pick the latitude and longitude fields to see your map.'}
            modePicker={
                settings.locksMode
                    ? null
                    : {
                          disabled: !canEdit,
                          reservedWidth: SETTINGS_BUTTON_SPACE,
                          onChange: (id) => save('mode', id),
                      }
            }
            panel={
                <SettingsPanel
                    base={base}
                    settings={settings}
                    isOpen={isOpen}
                    onToggle={() => setIsOpen(!isOpen)}
                />
            }
            renderMap={(mapStyle) => (
                <BaseMap key={settings.table.id} settings={settings} mapStyle={mapStyle} />
            )}
        />
    );
}

initializeBlock(() => <App />);
