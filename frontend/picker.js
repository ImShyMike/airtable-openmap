import {useEffect, useId, useLayoutEffect, useRef, useState} from 'react';
import {CheckIcon, ChevronIcon, FieldIcon, SearchIcon} from './icons';

const EDGE = 8;
const GAP = 4;
const MAX_HEIGHT = 300;
const MIN_WIDTH = 220;

function placeBeside(button) {
    const {left, right, top, bottom, width} = button.getBoundingClientRect();
    const spaceBelow = innerHeight - bottom - GAP - EDGE;
    const spaceAbove = top - GAP - EDGE;
    const opensUp = spaceBelow < MAX_HEIGHT && spaceAbove > spaceBelow;
    const popoverWidth = Math.min(Math.max(width, MIN_WIDTH), innerWidth - EDGE * 2);
    return {
        width: popoverWidth,
        left: Math.max(EDGE, Math.min(left, right - popoverWidth)),
        maxHeight: Math.min(MAX_HEIGHT, opensUp ? spaceAbove : spaceBelow),
        ...(opensUp ? {bottom: innerHeight - top + GAP} : {top: bottom + GAP}),
    };
}

function OptionList({labelId, options, value, searchHint, place, buttonRef, onPick, onClose}) {
    const listId = useId();
    const popoverRef = useRef(null);
    const focusRef = useRef(null);
    const [query, setQuery] = useState('');
    const matches = options.filter(({name}) =>
        name.toLowerCase().includes(query.trim().toLowerCase()),
    );
    const [activeIndex, setActiveIndex] = useState(() =>
        Math.max(
            0,
            options.findIndex(({id}) => id === value),
        ),
    );
    const activeId = matches[activeIndex] ? `${listId}-${activeIndex}` : undefined;

    useLayoutEffect(() => focusRef.current.focus({preventScroll: true}), []);

    // A list that opens upward would pull the search box down as the results shrink.
    useLayoutEffect(() => {
        const {style, offsetHeight} = popoverRef.current;
        if ('bottom' in place) style.minHeight = `${offsetHeight}px`;
    }, [place]);

    useLayoutEffect(() => {
        if (activeId) document.getElementById(activeId)?.scrollIntoView({block: 'nearest'});
    }, [activeId]);

    useEffect(() => {
        const closeIfOutside = ({target}) => {
            const isInside = [popoverRef, buttonRef].some(({current}) => current?.contains(target));
            if (!isInside) onClose();
        };
        const closeIfWindow = ({target}) => {
            if (target === window) onClose();
        };
        const events = [
            [document, 'pointerdown', closeIfOutside],
            [document, 'scroll', closeIfOutside],
            [window, 'resize', onClose],
            [window, 'blur', closeIfWindow],
        ];
        for (const [target, name, handler] of events) target.addEventListener(name, handler, true);
        return () => {
            for (const [target, name, handler] of events) {
                target.removeEventListener(name, handler, true);
            }
        };
    }, [buttonRef, onClose]);

    const onKeyDown = (event) => {
        if (event.nativeEvent.isComposing) return;
        const last = matches.length - 1;
        const moves = {
            ArrowDown: activeIndex >= last ? 0 : activeIndex + 1,
            ArrowUp: activeIndex <= 0 ? Math.max(0, last) : activeIndex - 1,
        };
        if (event.key in moves) {
            event.preventDefault();
            setActiveIndex(moves[event.key]);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (matches[activeIndex]) onPick(matches[activeIndex].id);
        } else if (event.key === 'Escape' || event.key === 'Tab') {
            event.preventDefault();
            event.stopPropagation();
            buttonRef.current.focus();
            onClose();
        }
    };

    const listProps = {
        id: listId,
        role: 'listbox',
        'aria-labelledby': labelId,
    };

    return (
        <div ref={popoverRef} className="popover" style={place} onKeyDown={onKeyDown}>
            {searchHint && (
                <div className="popover-search">
                    <SearchIcon />
                    <input
                        ref={focusRef}
                        type="text"
                        role="combobox"
                        placeholder={searchHint}
                        aria-label={searchHint}
                        aria-expanded="true"
                        aria-controls={listId}
                        aria-activedescendant={activeId}
                        autoComplete="off"
                        spellCheck="false"
                        value={query}
                        onChange={({target}) => {
                            setQuery(target.value);
                            setActiveIndex(0);
                        }}
                    />
                </div>
            )}
            <ul
                {...listProps}
                {...(searchHint
                    ? null
                    : {ref: focusRef, tabIndex: -1, 'aria-activedescendant': activeId})}
            >
                {matches.map(({id, name, type}, index) => (
                    <li
                        key={id}
                        id={`${listId}-${index}`}
                        role="option"
                        aria-selected={id === value}
                        className={index === activeIndex ? 'active' : undefined}
                        onPointerMove={() => setActiveIndex(index)}
                        onClick={() => onPick(id)}
                    >
                        {type && <FieldIcon type={type} />}
                        <span className="option-name" title={name}>
                            {name}
                        </span>
                        {id === value && <CheckIcon />}
                    </li>
                ))}
            </ul>
            {!matches.length && <p className="popover-empty">No results</p>}
        </div>
    );
}

export function Picker({label, value, options, placeholder, searchHint, disabled, onChange}) {
    const labelId = useId();
    const valueId = useId();
    const buttonRef = useRef(null);
    const [place, setPlace] = useState(null);
    const [close] = useState(() => () => setPlace(null));
    const selected = options.find(({id}) => id === value);

    return (
        <div className="setting">
            <span id={labelId} className="setting-label">
                {label}
            </span>
            <button
                ref={buttonRef}
                type="button"
                className="setting-control"
                aria-haspopup="listbox"
                aria-expanded={Boolean(place)}
                aria-labelledby={`${labelId} ${valueId}`}
                disabled={disabled}
                onClick={() => setPlace(place ? null : placeBeside(buttonRef.current))}
                onKeyDown={(event) => {
                    if (place || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
                    event.preventDefault();
                    setPlace(placeBeside(buttonRef.current));
                }}
            >
                {selected?.type && <FieldIcon type={selected.type} />}
                <span
                    id={valueId}
                    className={selected ? 'option-name' : 'option-name placeholder'}
                    title={selected?.name}
                >
                    {selected?.name ?? placeholder}
                </span>
                <ChevronIcon />
            </button>
            {place && (
                <OptionList
                    labelId={labelId}
                    options={options}
                    value={value}
                    searchHint={searchHint}
                    place={place}
                    buttonRef={buttonRef}
                    onPick={(id) => {
                        buttonRef.current.focus();
                        close();
                        if (id !== value) onChange(id);
                    }}
                    onClose={close}
                />
            )}
        </div>
    );
}
