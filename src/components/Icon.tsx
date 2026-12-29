const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  history: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  insights: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 3.5v5M15 14l4 3.5',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  groups: 'M9 5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM3 19.5c.7-3.4 3-5.5 6-5.5s5.3 2.1 6 5.5M16 5.3a3.3 3.3 0 0 1 0 6.4M17.5 14.3c2 .7 3.2 2.5 3.7 5.2',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  food: 'M4 11h16a8 8 0 0 1-5 7.5V20H9v-1.5A8 8 0 0 1 4 11zM9 7V4M13 7V4',
  transport: 'M7.5 4h9A2.5 2.5 0 0 1 19 6.5v8a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 14.5v-8A2.5 2.5 0 0 1 7.5 4zM5 11h14M8 17v2.5M16 17v2.5M8.5 14h.01M15.5 14h.01',
  bills: 'M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9 8.5h6M9 12.5h6',
  shopping: 'M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1',
  health: 'M12 20s-8-5-8-10.5A4.3 4.3 0 0 1 12 7.5a4.3 4.3 0 0 1 8 2C20 15 12 20 12 20z',
  fun: 'M4 7h16v3.5a1.5 1.5 0 0 0 0 3V17H4v-3.5a1.5 1.5 0 0 0 0-3zM14 7v10',
  other: 'M6 12h.01M12 12h.01M18 12h.01',
  close: 'M6 6l12 12M18 6L6 18',
  backspace: 'M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4',
  next: 'M9 6l6 6-6 6',
  previous: 'M15 6l-6 6 6 6',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  upload: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  share: 'M12 15V4M8 7.5L12 3.5l4 4M6 11.5v8h12v-8',
  phone: 'M9.5 3h5A2.5 2.5 0 0 1 17 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 18.5v-13A2.5 2.5 0 0 1 9.5 3zM11 18h2',
  chat: 'M4 5h16v11H10l-4 4v-4H4z',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c1-4 4-6 8-6s7 2 8 6',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
}

export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
