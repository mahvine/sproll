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
    question: 'Will you water them or leave them be?',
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
    question: 'What will you name them?',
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
    question: 'What will you grow for them?',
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
    question: 'How will you keep them off the carrots?',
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
    question: 'Will you build them a tiny house?',
  },
  '🌽': {
    one: 'corn stalk',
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

// one emoji: a pictograph (with optional variation selector, skin tone and
// tag characters), possibly joined to more with ZWJ; or a flag; or a keycap
const PICTO = String.raw`\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?[\u{E0020}-\u{E007F}]*`;
const ONE_EMOJI = new RegExp(
  String.raw`^(?:${PICTO}(?:\u200D${PICTO})*|\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3)$`,
  'u'
);

/** Exactly one emoji (any, not just the suggestions), trimmed; otherwise null. */
export const cleanEmoji = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length > 0 && t.length <= 40 && ONE_EMOJI.test(t) ? t : null;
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
  'Not a single die left over! How did your garden turn out?',
  'Every die found a home. What would you plant next?',
  "Nothing left over. What's your favourite spot in your garden?",
];
const SKIPPED = [
  'Garden done! How did it turn out?',
  'What would you grow in the empty spots?',
  "How's your garden looking?",
];

/** The playful question the player answers in their own words. */
export const commentQuestion = (
  emoji: string | undefined,
  leftovers: number,
  key: string
): string => {
  const g = emoji ? GROWABLES[emoji] : undefined;
  if (emoji && g && leftovers > 0) {
    const count = NUMBER_WORDS[leftovers] ?? String(leftovers);
    const what = leftovers === 1 ? `${count} ${g.one}` : `${count} ${g.many}`;
    return `${what} ${g.verb}! ${g.question}`;
  }
  if (emoji && cleanEmoji(emoji) && leftovers > 0) {
    // an emoji they typed themselves: no script for it, so ask openly
    const count = NUMBER_WORDS[leftovers] ?? String(leftovers);
    return `${count} ${emoji} showed up in your garden! What's their story?`;
  }
  const pool = leftovers === 0 ? NO_LEFTOVERS : SKIPPED;
  return pool[Math.floor(hash(key) * pool.length)]!;
};

/** The emoji that lead the comment: one per leftover die (up to 6), or a seedling. */
export const commentEmoji = (
  emoji: string | undefined,
  leftovers: number
): string =>
  emoji && cleanEmoji(emoji) && leftovers > 0
    ? emoji.repeat(Math.min(leftovers, 6))
    : '🌱';

export const WORDS_MAX = 280;

/**
 * The player's own words, tidied for a comment: trimmed, at most two line
 * breaks in a row, capped in length. Links are refused (null), so the app
 * account never posts a link before Reddit approves it.
 */
export const cleanWords = (raw: unknown): string | null => {
  if (typeof raw !== 'string') return null;
  const t = raw
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (t.length === 0 || t.length > WORDS_MAX) return null;
  if (
    /https?:\/\/|www\.|\]\(|\b[a-z0-9-]+\.(com|net|org|io|gg|ly|co)\b/i.test(t)
  )
    return null;
  return t;
};
