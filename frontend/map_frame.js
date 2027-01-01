import {useState} from 'react';
import {makePalette} from './colors.mjs';
import {ModePicker} from './mode_picker';
import {findMapStyle, resolveMode} from './options';

// The page around the map: colors, the map type bar, and a message until the fields are picked.
export function MapFrame({settings, colorScheme, emptyText, modePicker, panel, renderMap}) {
    const [recordCount, setRecordCount] = useState(0);
    const {color, tint, shade} = makePalette(settings.color, false);

    return (
        <div
            className={`app ${colorScheme}`}
            style={{'--accent': color, '--accent-tint': tint, '--accent-shade': shade}}
        >
            <main>
                {emptyText ? (
                    <p className="empty">{emptyText}</p>
                ) : (
                    renderMap({
                        ...findMapStyle(settings.mapStyle, colorScheme),
                        onRecordCount: setRecordCount,
                    })
                )}
                {modePicker && (
                    <div className="toolbar">
                        <ModePicker
                            mode={resolveMode(settings.mode, recordCount)}
                            {...modePicker}
                        />
                    </div>
                )}
            </main>
            {panel}
        </div>
    );
}
