function Icon({children, strokeWidth = 1.5}) {
    return (
        <svg
            className="icon"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            aria-hidden="true"
        >
            {children}
        </svg>
    );
}

export function SettingsIcon() {
    return (
        <Icon>
            <path d="M2 5h6M12 5h2M2 11h2M8 11h6" />
            <circle cx="10" cy="5" r="2" />
            <circle cx="6" cy="11" r="2" />
        </Icon>
    );
}

export function ShowAllIcon() {
    return (
        <Icon strokeWidth={2.5}>
            <path d="M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3" />
        </Icon>
    );
}

const MODE_SHAPES = {
    dots: (
        <g fill="currentColor" stroke="none">
            <circle cx="4" cy="4.5" r="2" />
            <circle cx="11.5" cy="6" r="2" />
            <circle cx="6" cy="12" r="2" />
        </g>
    ),
    clusters: (
        <>
            <circle cx="6.5" cy="9.5" r="4.75" />
            <g fill="currentColor" stroke="none">
                <circle cx="6.5" cy="9.5" r="2.5" />
                <circle cx="13" cy="3" r="1.75" />
            </g>
        </>
    ),
    heatmap: (
        <g fill="currentColor" stroke="none">
            <circle cx="8" cy="8" r="7" opacity="0.25" />
            <circle cx="8" cy="8" r="4.5" opacity="0.45" />
            <circle cx="8" cy="8" r="2.2" />
        </g>
    ),
    countries: (
        <>
            <circle cx="8" cy="8" r="6.25" />
            <ellipse cx="8" cy="8" rx="2.75" ry="6.25" />
            <path d="M1.75 8h12.5" />
        </>
    ),
};

export function ModeIcon({mode}) {
    return <Icon>{MODE_SHAPES[mode]}</Icon>;
}

export function ChevronIcon() {
    return (
        <Icon>
            <path d="M4.5 6.5 8 10l3.5-3.5" />
        </Icon>
    );
}

export function CloseIcon() {
    return (
        <Icon>
            <path d="m4 4 8 8M12 4l-8 8" />
        </Icon>
    );
}

export function CheckIcon() {
    return (
        <Icon>
            <path d="m3.5 8.5 3 3 6-7" />
        </Icon>
    );
}

export function SearchIcon() {
    return (
        <Icon>
            <circle cx="7" cy="7" r="4.25" />
            <path d="m10.25 10.25 3.25 3.25" />
        </Icon>
    );
}

const FIELD_SHAPES = {
    text: <path d="m3 12.5 5-10 5 10M4.75 9h6.5" />,
    longText: <path d="M2.5 4h11M2.5 8h11M2.5 12h6.5" />,
    number: <path d="M6.25 2.5 5 13.5M11 2.5 9.75 13.5M3 6h10.5M2.5 10H13" />,
    select: (
        <>
            <circle cx="8" cy="8" r="6" />
            <path d="M5.5 7 8 9.5 10.5 7" />
        </>
    ),
    list: (
        <>
            <path d="M6 4h7.5M6 8h7.5M6 12h7.5" />
            <path d="M2.75 4h.01M2.75 8h.01M2.75 12h.01" strokeWidth="2" />
        </>
    ),
    checkbox: (
        <>
            <rect x="2.5" y="2.5" width="11" height="11" rx="2" />
            <path d="m5.5 8 2 2 3.25-4" />
        </>
    ),
    date: (
        <>
            <rect x="2.5" y="3.5" width="11" height="10" rx="1.5" />
            <path d="M2.5 7h11M5.5 2v3M10.5 2v3" />
        </>
    ),
    person: (
        <>
            <circle cx="8" cy="5.25" r="2.75" />
            <path d="M2.75 13.5c.5-2.5 2.5-4 5.25-4s4.75 1.5 5.25 4" />
        </>
    ),
    link: <path d="M2.5 4.5h6M2.5 8h4M2.5 11.5h4M9 11.5h4.5M11 9l2.5 2.5L11 14" />,
    file: <path d="M4 2.5h5l3.5 3.5v7.5H4zM9 2.5V6h3.5" />,
    formula: <path d="M11.5 3c-2-.75-3 .25-3.25 2L7.5 11c-.25 1.75-1.25 2.75-3 2M5.5 7h5" />,
};

const FIELD_SHAPE_BY_TYPE = {
    multilineText: 'longText',
    richText: 'longText',
    aiText: 'longText',
    number: 'number',
    currency: 'number',
    percent: 'number',
    autoNumber: 'number',
    count: 'number',
    rating: 'number',
    duration: 'number',
    singleSelect: 'select',
    externalSyncSource: 'select',
    multipleSelects: 'list',
    checkbox: 'checkbox',
    date: 'date',
    dateTime: 'date',
    createdTime: 'date',
    lastModifiedTime: 'date',
    singleCollaborator: 'person',
    multipleCollaborators: 'person',
    createdBy: 'person',
    lastModifiedBy: 'person',
    multipleRecordLinks: 'link',
    multipleAttachments: 'file',
    formula: 'formula',
    rollup: 'formula',
    multipleLookupValues: 'formula',
};

export function FieldIcon({type}) {
    return <Icon>{FIELD_SHAPES[FIELD_SHAPE_BY_TYPE[type] ?? 'text']}</Icon>;
}
