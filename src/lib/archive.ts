export interface ArchivePlate {
  name: string;
  file: string;
  label: string;
  note: string;
  page: number;
}

export const ARCHIVE_PLATES: ArchivePlate[] = [
  {
    name: 'doom-front',
    file: '/catalog/archive/doom-front.png',
    label: 'Front elevation',
    note: 'The complete silhouette: hood, mask, tunic, cape and greaves.',
    page: 6,
  },
  {
    name: 'doom-three-quarter',
    file: '/catalog/archive/doom-three-quarter.png',
    label: 'Three-quarter',
    note: 'The cape falls behind the shoulder; the belt anchors the volume.',
    page: 6,
  },
  {
    name: 'doom-left-profile',
    file: '/catalog/archive/doom-left-profile.png',
    label: 'Left profile',
    note: 'The hood’s forward pitch and the cape’s floor-length drop.',
    page: 6,
  },
  {
    name: 'doom-right-profile',
    file: '/catalog/archive/doom-right-profile.png',
    label: 'Right profile',
    note: 'A mirrored study used to keep the pattern symmetrical.',
    page: 6,
  },
  {
    name: 'doom-rear',
    file: '/catalog/archive/doom-rear.png',
    label: 'Rear elevation',
    note: 'The unbroken cape panel and the clasp placement at the neck.',
    page: 6,
  },
  {
    name: 'doom-rear-three-quarter',
    file: '/catalog/archive/doom-rear-three-quarter.png',
    label: 'Rear three-quarter',
    note: 'A working view of the cape’s sweep and hem clearance.',
    page: 6,
  },
  {
    name: 'component-hood-mask',
    file: '/catalog/archive/component-hood-mask.png',
    label: 'Hood & mask',
    note: 'The green wool hood, steel faceplate and recessed eye line.',
    page: 7,
  },
  {
    name: 'component-cape-clasps',
    file: '/catalog/archive/component-cape-clasps.png',
    label: 'Cape & clasps',
    note: 'Round gold-tone clasps hold the cape at the collarbone.',
    page: 7,
  },
  {
    name: 'component-belt-tunic',
    file: '/catalog/archive/component-belt-tunic.png',
    label: 'Belted tunic',
    note: 'The A-line wool body, leather belt and softened shoulder.',
    page: 7,
  },
  {
    name: 'component-elbow-forearm',
    file: '/catalog/archive/component-elbow-forearm.png',
    label: 'Elbow break',
    note: 'The joint line between the tunic sleeve and the gauntlet.',
    page: 7,
  },
  {
    name: 'component-gauntlet',
    file: '/catalog/archive/component-gauntlet.png',
    label: 'Gauntlet',
    note: 'Segmented steel over a supple leather glove.',
    page: 7,
  },
  {
    name: 'component-shin-boot',
    file: '/catalog/archive/component-shin-boot.png',
    label: 'Shin & boot',
    note: 'Overlapped steel shins with a broad, grounded toe.',
    page: 7,
  },
];

export const ARCHIVE_WEARABLES = [
  { id: 'doom-sovereign', plate: '/catalog/archive/doom-front.png', note: 'The complete look' },
  { id: 'doom-helm', plate: '/catalog/archive/component-hood-mask.png', note: 'Hood & faceplate' },
  { id: 'doom-tunic', plate: '/catalog/archive/component-belt-tunic.png', note: 'Belted tunic' },
  { id: 'doom-cape', plate: '/catalog/archive/component-cape-clasps.png', note: 'Clasped cape' },
  { id: 'doom-gauntlets', plate: '/catalog/archive/component-gauntlet.png', note: 'Segmented gauntlets' },
  { id: 'doom-boots', plate: '/catalog/archive/component-shin-boot.png', note: 'Siege boots' },
];
