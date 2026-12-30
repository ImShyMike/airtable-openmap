import {makePalette} from './colors.mjs';
import {ModePicker} from './mode_picker';
import {findMapStyle} from './options';

// The page around the map: colors, the map type bar, and a message until the fields are picked.
export function MapFrame({settings, colorScheme, emptyText, modePicker, panel, renderMap}) {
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
                    renderMap(findMapStyle(settings.mapStyle, colorScheme))
                )}
                {modePicker && (
                    <div className="toolbar">
                        <ModePicker mode={settings.mode} {...modePicker} />
                    </div>
                )}
            </main>
            {panel}
        </div>
    );
}
