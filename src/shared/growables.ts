/**
 * What can grow on a finished garden's leftover dice, and the playful line a
 * comment posts about it. Lines are first person (the comment is the
 * player's) and end with a question, so the thread has something to answer.
 */
type Growable = {
  one: string;
  many: string;
  /** Past-tense verb: "grew", "hatched", "moved in"... */
  verb: string;
  question: string;
};

export const GROWABLES: Readonly<Record<string, Growable>> = {
  '🌻': {
    one: 'sunflower',
    many: 'sunflowers',
    verb: 'grew',
    question: 'Which way should they face?',
  },
  '🍄': {
    one: 'mushroom',
    many: 'mushrooms',
    verb: 'popped up',
    question: 'Tasty or suspicious?',
  },
  '🐝': {
    one: 'bee',
    many: 'bees',
    verb: 'moved in',
    question: 'What should they pollinate first?',
  },
  '🌵': {
    one: 'cactus',
    many: 'cacti',
    verb: 'grew',
    question: 'Do I water them or leave them be?',
  },
  '🍓': {
    one: 'strawberry',
    many: 'strawberries',
    verb: 'grew',
    question: 'Jam or smoothie?',
  },
  '🐸': {
    one: 'frog',
    many: 'frogs',
    verb: 'hopped in',
    question: 'What should I name them?',
  },
  '🌈': {
    one: 'rainbow',
    many: 'rainbows',
    verb: 'appeared',
    question: 'Is there gold at the end?',
  },
  '🦋': {
    one: 'butterfly',
    many: 'butterflies',
    verb: 'landed',
    question: 'Where are they flying off to?',
  },
  '🐣': {
    one: 'chick',
    many: 'chicks',
    verb: 'hatched',
    question: 'What should I grow for them?',
  },
  '🐌': {
    one: 'snail',
    many: 'snails',
    verb: 'slid in',
    question: 'Racing or resting?',
  },
  '🥕': {
    one: 'carrot',
    many: 'carrots',
    verb: 'grew',
    question: 'Soup or snack?',
  },
  '🐞': {
    one: 'ladybug',
    many: 'ladybugs',
    verb: 'landed',
    question: 'Lucky or just visiting?',
  },
  '🌷': {
    one: 'tulip',
    many: 'tulips',
    verb: 'bloomed',
    question: 'What colour should the next ones be?',
  },
  '🐇': {
    one: 'bunny',
    many: 'bunnies',
    verb: 'hopped in',
    question: 'How do I keep them off the carrots?',
  },
  '🍅': {
    one: 'tomato',
    many: 'tomatoes',
    verb: 'ripened',
    question: 'Salad or salsa?',
  },
  '🦔': {
    one: 'hedgehog',
    many: 'hedgehogs',
    verb: 'wandered in',
    question: 'Should I build them a tiny house?',
  },
  '🌽': {
    one: 'corn',
    many: 'corn stalks',
    verb: 'grew',
    question: 'Popcorn or on the cob?',
  },
  '🐢': {
    one: 'turtle',
    many: 'turtles',
    verb: 'crawled in',
    question: 'How long until they cross the garden?',
  },
  '🍉': {
    one: 'watermelon',
    many: 'watermelons',
    verb: 'grew',
    question: "Who's coming to the picnic?",
  },
  '🦆': {
    one: 'duck',
    many: 'ducks',
    verb: 'waddled in',
    question: 'Pond or puddle?',
  },
  '🎃': {
    one: 'pumpkin',
    many: 'pumpkins',
    verb: 'grew',
    question: "Pie or jack-o'-lantern?",
  },
  '🐛': {
    one: 'caterpillar',
    many: 'caterpillars',
    verb: 'crawled in',
    question: 'What will they turn into?',
  },
  '🍀': {
    one: 'clover',
    many: 'clovers',
    verb: 'sprouted',
    question: 'Feeling lucky?',
  },
  '🐔': {
    one: 'hen',
    many: 'hens',
    verb: 'moved in',
    question: 'Eggs for breakfast?',
  },
};

export const isGrowable = (e: unknown): e is string =>
  typeof e === 'string' && Object.hasOwn(GROWABLES, e);

const NUMBER_WORDS = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
];

/** Stable 0..1 from a string (FNV-1a with a final mix). */
const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** A random but stable choice of `n` growables for one result. */
export const growableChoices = (key: string, n = 8): string[] =>
  Object.keys(GROWABLES)
    .map((e) => ({ e, r: hash(`${key}:${e}`) }))
    .sort((a, b) => a.r - b.r)
    .slice(0, n)
    .map((x) => x.e);

const NO_LEFTOVERS = [
  '🌱 Not a single die left over in my garden. What would you plant next?',
  '🌱 Every die found a home in my garden today. How did yours turn out?',
  '🌱 My garden came out tidy, nothing left over. Did yours?',
  '🌱 Garden done, all planted. What was your favourite part?',
];
const SKIPPED = [
  '🌱 My garden is finished! What do you think I should grow in the empty spots?',
  "🌱 Finished my garden. Anyone else's look a bit wild?",
  '🌱 Garden done. What would you have planted?',
];

/** The comment a player posts: a playful line about their garden, no stats. */
export const commentLine = (
  emoji: string | undefined,
  leftovers: number,
  key: string
): string => {
  const g = emoji ? GROWABLES[emoji] : undefined;
  if (emoji && g && leftovers > 0) {
    const count = NUMBER_WORDS[leftovers] ?? String(leftovers);
    const what = leftovers === 1 ? `${count} ${g.one}` : `${count} ${g.many}`;
    return `${emoji.repeat(Math.min(leftovers, 6))} ${what} ${g.verb} in my garden. ${g.question}`;
  }
  const pool = leftovers === 0 ? NO_LEFTOVERS : SKIPPED;
  return pool[Math.floor(hash(key) * pool.length)]!;
};
