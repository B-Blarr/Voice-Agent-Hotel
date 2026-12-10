import doubleRoomImage from '../assets/doppelzimmer.webp';
import singleRoomImage from '../assets/einzelzimmer.webp';
import suiteImage from '../assets/suite.webp';

/** What the website says and shows about a room category. Prices and free rooms come from the API. */
export type RoomContent = {
  code: string;
  name: string;
  article: 'das' | 'die';
  image: string;
  alt: string;
  text: string;
  tags: string[];
};

export const ROOMS: RoomContent[] = [
  {
    code: 'einzelzimmer',
    name: 'Einzelzimmer',
    article: 'das',
    image: singleRoomImage,
    alt: 'Einzelzimmer mit Holzbett, karierter Bettwäsche und Fenster ins Grüne',
    text: 'Für alle, die allein unterwegs sind, beruflich oder zum Wandern. Ruhig, hell und mit Dusche. Ein Einzelzimmer im Erdgeschoss ist barrierefrei.',
    tags: ['Dusche', 'Frühstück inklusive'],
  },
  {
    code: 'doppelzimmer',
    name: 'Doppelzimmer',
    article: 'das',
    image: doubleRoomImage,
    alt: 'Doppelzimmer mit Holzwänden, zwei Betten und Schreibtisch',
    text: 'Unsere häufigste Zimmerart, mit Dusche, viele zusätzlich mit Badewanne. In einigen lassen sich die beiden Betten trennen. Für ein Kind bis 12 Jahre stellen wir ein Zustellbett dazu.',
    tags: ['Betten teils trennbar', 'Zustellbett möglich'],
  },
  {
    code: 'suite',
    name: 'Suite',
    article: 'die',
    image: suiteImage,
    alt: 'Suite unter dem Dach mit Holzbalken, Kamin und großem Bett',
    text: 'Zwei Suiten im zweiten Stock, beide mit Waldblick und Whirlpool-Badewanne. Viel Platz für einen längeren Aufenthalt oder ein besonderes Wochenende.',
    tags: ['Waldblick', 'Whirlpool-Badewanne'],
  },
];
