// Direction B — Ancient Codex
// Feel: illuminated manuscript, scholarly, aged parchment, deep amber warmth

export const colors = {
  bg: '#1C1208',
  bgDeep: '#120D06',
  sidebar: '#150E06',
  sidebarBorder: 'rgba(60,179,113,0.12)',
  green: '#3CB371',
  greenDim: 'rgba(60,179,113,0.3)',
  greenFaint: 'rgba(60,179,113,0.07)',
  greenBorder: 'rgba(60,179,113,0.6)',
  gold: '#C8A020',
  goldDim: 'rgba(200,160,32,0.4)',
  goldFaint: 'rgba(200,160,32,0.08)',
  goldBorder: 'rgba(200,160,32,0.15)',
  text: '#F0E0C4',
  textDim: 'rgba(240,224,196,0.4)',
  textFaint: 'rgba(240,224,196,0.22)',
  nodeLiving: '#3CB371',
  nodeHistorical: '#C8A020',
  nodeUnknown: 'rgba(240,224,196,0.25)',
  edgeParent: 'rgba(60,179,113,0.5)',
  edgeSpouse: 'rgba(200,160,32,0.5)',
  edgeOther: 'rgba(240,224,196,0.2)',
} as const;

export const fonts = {
  mono: "'Courier New', Courier, monospace",
} as const;

export const spacing = {
  sidebarWidth: 220,
  titlebarHeight: 32,
  detailPanelWidth: 280,
} as const;
