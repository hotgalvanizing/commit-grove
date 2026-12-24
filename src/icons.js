// A common 24-unit drawing grid for interface icons.
const paths = {
  book:'M12 6Q8 3 2 5V20Q8 18 12 21Q16 18 22 20V5Q16 3 12 6V21',
  download:'M12 3V15M7 10L12 15L17 10M3 15V19Q3 21 5 21H19Q21 21 21 19V15',
  upload:'M12 15V3M7 8L12 3L17 8M3 15V19Q3 21 5 21H19Q21 21 21 19V15',
  file:'M14 2H6Q4 2 4 4V20Q4 22 6 22H18Q20 22 20 20V8L14 2V8H20M12 18V11M9 14L12 11L15 14',
  box:'M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22',
  layers:'M12 2L22 7L12 12L2 7ZM2 12L12 17L22 12M2 17L12 22L22 17',
  mouse:'M5 9A7 7 0 0 1 19 9V15A7 7 0 0 1 5 15ZM12 7V10',
  plus:'M12 5V19M5 12H19', minus:'M5 12H19',
  reset:'M3 10A9 9 0 1 1 5 18M3 4V10H9',
  full:'M8 4H4V8M16 4H20V8M4 16V20H8M16 20H20V16',
  shrink:'M4 8H8V4M16 4V8H20M4 16H8V20M16 20V16H20',
  calendar:'M5 5H19Q21 5 21 7V19Q21 21 19 21H5Q3 21 3 19V7Q3 5 5 5ZM7 3V7M17 3V7M3 10H21M7 14H8M12 14H13M7 17H8',
  ruler:'M2 15L15 2L22 9L9 22ZM12 5L15 8M9 8L11 10M6 11L9 14',
  down:'M6 9L12 15L18 9',arrow:'M3 12H20M14 6L20 12L14 18',
  settings:'M3 7H7M13 7H21M3 17H12M18 17H21M7 7A3 3 0 1 0 13 7A3 3 0 1 0 7 7M12 17A3 3 0 1 0 18 17A3 3 0 1 0 12 17',
  type:'M4 7V4H20V7M12 4V20M8 20H16',
  lock:'M6 10H18Q20 10 20 12V19Q20 21 18 21H6Q4 21 4 19V12Q4 10 6 10ZM8 10V7A4 4 0 0 1 16 7V10M12 15V17',
  external:'M6 18L18 6M7 6H18V17',close:'M6 6L18 18M18 6L6 18',
  base:'M3 13L6 8H18L21 13V17H3ZM3 13H21',
  text:'M3 6H21V18H3ZM7 10H11M9 10V14M14 10H17M14 14H16',
  columns:'M2 21H22M4 18V8H7V18M10 18V3H13V18M16 18V11H19V18',
  check:'M5 12L10 17L20 7', loading:'M21 12A9 9 0 1 1 12 3',
  add:'M6 12H18M12 6V18'
}
const custom = {
  block:'<path fill="currentColor" fill-opacity=".15" d="M5 5.5L12 9V22L5 18.5Z"/><path d="M5 5.5L12 2L19 5.5V18.5L12 22L5 18.5ZM5 5.5L12 9L19 5.5M12 9V22"/>',
  cylinder:'<path fill="currentColor" fill-opacity=".15" d="M5 5L12 8V22L5 19Z"/><ellipse cx="12" cy="5.5" rx="7" ry="3.2"/><path d="M5 5.5V18.5C5 22.7 19 22.7 19 18.5V5.5"/>',
  github:'<path stroke="none" fill="currentColor" d="M12 .8C5.7.8.6 5.9.6 12.2a11.4 11.4 0 0 0 7.8 10.83c.57.1.78-.25.78-.55v-2.14c-3.17.69-3.84-1.35-3.84-1.35-.52-1.32-1.27-1.67-1.27-1.67-1.04-.7.08-.69.08-.69 1.15.08 1.75 1.18 1.75 1.18 1.02 1.75 2.68 1.24 3.33.95.1-.74.4-1.24.73-1.53-2.53-.29-5.2-1.27-5.2-5.63 0-1.25.45-2.27 1.18-3.06-.12-.29-.51-1.45.11-3.02 0 0 .96-.31 3.14 1.16a10.9 10.9 0 0 1 5.72 0c2.17-1.47 3.13-1.16 3.13-1.16.62 1.57.23 2.73.11 3.02.73.8 1.17 1.81 1.17 3.06 0 4.37-2.67 5.34-5.21 5.62.41.36.77 1.05.77 2.11v3.14c0 .31.21.66.78.55A11.4 11.4 0 0 0 23.4 12.2C23.4 5.9 18.3.8 12 .8Z"/>'
}
export function icon(name) {
  const width=['block','cylinder'].includes(name)?1.45:name==='check'?2.8:1.8
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+width+'" stroke-linecap="round" stroke-linejoin="round">'+(custom[name] || '<path d="'+paths[name]+'"/>')+'</svg>'
}
