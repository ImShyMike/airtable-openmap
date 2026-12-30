function Icon({children}) {
    return (
        <svg
            className="icon"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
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
        <Icon>
            <path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5" />
            <circle cx="8" cy="8" r="2" fill="currentColor" stroke="none" />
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
