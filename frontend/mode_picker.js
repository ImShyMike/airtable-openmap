import {useLayoutEffect, useRef, useState} from 'react';
import {ModeIcon} from './icons';
import {MODES} from './settings';

const BAR_PADDING = 6;
const ICON_BUTTON_WIDTH = 34;
const SETTINGS_BUTTON_SPACE = 44;

export function ModePicker({mode, disabled, onChange}) {
    const barRef = useRef(null);
    const [nameWidths, setNameWidths] = useState(null);
    const [availableWidth, setAvailableWidth] = useState(Infinity);

    useLayoutEffect(() => {
        const names = [...barRef.current.querySelectorAll('.mode-name > span')];
        setNameWidths(names.map((name) => name.getBoundingClientRect().width));

        const toolbar = barRef.current.parentElement;
        const updateWidth = () => setAvailableWidth(toolbar.clientWidth - SETTINGS_BUTTON_SPACE);
        updateWidth();
        const observer = new ResizeObserver(updateWidth);
        observer.observe(toolbar);
        return () => observer.disconnect();
    }, []);

    const selected = MODES.findIndex(({id}) => id === mode);
    const fullWidth = (nameWidths ?? []).reduce(
        (total, width) => total + ICON_BUTTON_WIDTH + width,
        BAR_PADDING,
    );
    const showsAllNames = fullWidth <= availableWidth;
    const shownWidths = nameWidths?.map((width, index) =>
        showsAllNames || index === selected ? width : 0,
    );
    const highlight = shownWidths && {
        width: ICON_BUTTON_WIDTH + shownWidths[selected],
        transform: `translateX(${shownWidths
            .slice(0, selected)
            .reduce((total, width) => total + ICON_BUTTON_WIDTH + width, 0)}px)`,
    };

    return (
        <div ref={barRef} className="modes" role="group" aria-label="Map type">
            {highlight && <span className="modes-highlight" style={highlight} />}
            {MODES.map(({id, name}, index) => (
                <button
                    key={id}
                    type="button"
                    title={name}
                    aria-label={name}
                    aria-pressed={mode === id}
                    disabled={disabled}
                    onClick={() => onChange(id)}
                >
                    <ModeIcon mode={id} />
                    <span className="mode-name" style={{width: shownWidths?.[index]}}>
                        <span>{name}</span>
                    </span>
                </button>
            ))}
        </div>
    );
}
