export type TabIconName = 'pratica' | 'suona' | 'accordi' | 'accordatore' | 'metronomo' | 'progressi';

export interface TabIconProps {
  readonly name: TabIconName;
}

/** Icone a tratto, 24×24, coerenti con il resto dell'interfaccia. */
export function TabIcon({ name }: TabIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="tab-icon"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {name === 'pratica' ? (
        <>
          <path d="M9 18V6l10-2v12" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="16.5" cy="16" r="2.5" />
        </>
      ) : null}
      {name === 'suona' ? (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M10 8.8v6.4l5-3.2z" fill="currentColor" stroke="none" />
        </>
      ) : null}
      {name === 'accordi' ? (
        <>
          <path d="M5 4v16M12 4v16M19 4v16" />
          <path d="M4 8h16M4 16h16" />
          <circle cx="9" cy="8" r="1.6" fill="currentColor" stroke="none" />
          <circle cx="15" cy="16" r="1.6" fill="currentColor" stroke="none" />
        </>
      ) : null}
      {name === 'accordatore' ? (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 12l4-4" />
          <path d="M12 3.5v2M20.5 12h-2M12 20.5v-2M3.5 12h2" />
        </>
      ) : null}
      {name === 'metronomo' ? (
        <>
          <path d="M9 3h6l4 18H5z" />
          <path d="M12 15l5-9" />
          <circle cx="12" cy="15" r="1.4" fill="currentColor" stroke="none" />
        </>
      ) : null}
      {name === 'progressi' ? (
        <>
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        </>
      ) : null}
    </svg>
  );
}
