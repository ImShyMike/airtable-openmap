import {useEffect, useId, useState} from 'react';
import {parseDistance} from './precision.mjs';

export function DistanceField({label, value, disabled, onChange}) {
    const labelId = useId();
    const [text, setText] = useState(String(value));
    useEffect(() => setText(String(value)), [value]);

    const finishTyping = () => {
        const distance = parseDistance(text) ?? value;
        setText(String(distance));
        if (distance !== value) onChange(distance);
    };

    return (
        <div className="setting">
            <span id={labelId} className="setting-label">
                {label}
            </span>
            <div className="setting-control text-control">
                <input
                    type="text"
                    inputMode="decimal"
                    className="text-input"
                    aria-labelledby={labelId}
                    autoComplete="off"
                    value={text}
                    disabled={disabled}
                    onFocus={({target}) => target.select()}
                    onChange={({target}) => setText(target.value)}
                    onBlur={finishTyping}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') finishTyping();
                        if (event.key === 'Escape' && text !== String(value)) {
                            event.stopPropagation();
                            setText(String(value));
                        }
                    }}
                />
                <span className="unit">km</span>
            </div>
        </div>
    );
}

export function Switch({label, isOn, disabled, onChange}) {
    return (
        <button
            type="button"
            role="switch"
            className="setting switch"
            aria-checked={isOn}
            disabled={disabled}
            onClick={() => onChange(!isOn)}
        >
            <span>{label}</span>
            <span className="switch-track" />
        </button>
    );
}
