export interface OccasionFrame {
  id: string
  index: string
  label: string
  src: string
  alt: string
  meta: string
}

export const OCCASION_FRAMES: OccasionFrame[] = [
  {
    id: 'graduations',
    index: '01',
    label: 'Graduations',
    src: '/occasions/graduation.jpg',
    alt: 'Smiling university graduate in navy gown and mortarboard on sunlit stone steps',
    meta: 'Convocation portraits'
  },
  {
    id: 'birthday',
    index: '02',
    label: 'Birthday blasts',
    src: '/occasions/birthday.jpg',
    alt: 'Friends laughing around a wooden dinner table with lit birthday cake candles',
    meta: 'Private dinners'
  },
  {
    id: 'weddings',
    index: '03',
    label: 'Dream weddings',
    src: '/samples/frame-entrance.jpg',
    alt: 'Wedding ceremony entrance captured along a sunlit aisle with guests watching',
    meta: 'Ceremonies & receptions'
  },
  {
    id: 'office',
    index: '04',
    label: 'Office celebrations',
    src: '/occasions/office.jpg',
    alt: 'Creative colleagues clinking coffee mugs in a sunlit brick and glass studio',
    meta: 'Team offsites'
  },
  {
    id: 'stage',
    index: '05',
    label: 'Live concerts',
    src: '/samples/frame-stage.jpg',
    alt: 'Acoustic performers bathed in warm amber stage light on an outdoor courtyard stage',
    meta: 'Campus fests & gigs'
  },
  {
    id: 'festivities',
    index: '06',
    label: 'Festivities',
    src: '/occasions/festivities.jpg',
    alt: 'Friends laughing outdoors in warm sunlight surrounded by festive Holi colors',
    meta: 'Cultural gatherings'
  },
  {
    id: 'toasts',
    index: '07',
    label: 'Family brunches',
    src: '/samples/frame-toast.jpg',
    alt: 'Friends and family sharing a celebratory toast around a sunlit table',
    meta: 'Milestones & toasts'
  },
  {
    id: 'marathons',
    index: '08',
    label: 'Marathons & runs',
    src: '/occasions/marathon.jpg',
    alt: 'Morning runners striding along a tree-lined riverfront path in golden sunlight',
    meta: 'Endurance events'
  },
  {
    id: 'dance',
    index: '09',
    label: 'After-parties',
    src: '/samples/frame-dance.jpg',
    alt: 'Guests dancing beneath warm string lights in an evening courtyard reception',
    meta: 'Evening receptions'
  },
  {
    id: 'travel',
    index: '10',
    label: 'Travel journeys',
    src: '/occasions/travel.jpg',
    alt: 'Circle of friends seated on driftwood logs around a coastal beach bonfire at dusk',
    meta: 'Group retreats'
  }
]
