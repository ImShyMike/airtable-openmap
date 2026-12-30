import {useEffect, useRef, useState} from 'react';
import {CloseIcon, SearchIcon} from './icons';

const MAX_SHOWN = 200;

export function RecordList({records, nameField, onOpen, onClose}) {
    const closeRef = useRef(null);
    const [query, setQuery] = useState('');
    useEffect(() => closeRef.current.focus({preventScroll: true}), []);

    const named = records.map((record) => ({
        record,
        name: (nameField && record.getCellValueAsString(nameField)) || 'Unnamed record',
    }));
    const search = query.trim().toLowerCase();
    const matches = named.filter(({name}) => name.toLowerCase().includes(search));
    const hidden = matches.length - MAX_SHOWN;

    return (
        <section
            className="record-list"
            aria-label="Records"
            onKeyDown={({key}) => {
                if (key === 'Escape') onClose();
            }}
        >
            <h2>{records.length.toLocaleString()} records</h2>
            <button
                ref={closeRef}
                type="button"
                className="record-list-close"
                title="Close"
                aria-label="Close"
                onClick={onClose}
            >
                <CloseIcon />
            </button>
            <div className="popover-search">
                <SearchIcon />
                <input
                    type="text"
                    placeholder="Find a record"
                    aria-label="Find a record"
                    autoComplete="off"
                    spellCheck="false"
                    value={query}
                    onChange={({target}) => setQuery(target.value)}
                />
            </div>
            <ul>
                {matches.slice(0, MAX_SHOWN).map(({record, name}) => (
                    <li key={record.id}>
                        <button type="button" title={name} onClick={() => onOpen(record)}>
                            {name}
                        </button>
                    </li>
                ))}
            </ul>
            {!matches.length && <p>No results</p>}
            {hidden > 0 && <p>{hidden.toLocaleString()} more. Search to find them.</p>}
        </section>
    );
}
