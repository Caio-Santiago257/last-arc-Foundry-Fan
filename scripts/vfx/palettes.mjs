// Colour ramps shared by the spell and weapon animations. Each ramp runs from a
// particle's birth (first colour) to its death (last colour).
export const FIRE = [0xfff6c2, 0xffc23a, 0xff6a1f, 0xb4260c, 0x3a0d05];
export const EMBER = [0xffffff, 0xffd36b, 0xff7a2a];
export const ICE = [0xffffff, 0xd2f7ff, 0x7fd8ff, 0x3a86e0];
export const ELEC = [0xffffff, 0xfff59a, 0x8fe0ff, 0x4a6dff];
export const DARK = [0xe7c4ff, 0xa45cff, 0x5a1f99, 0x1c0633];
export const SHADOW = [0x2a0f40, 0x16061f, 0x050008];
export const HOLY = [0xffffff, 0xfff4c4, 0xffd66b, 0xe0a030];
export const NATURE = [0xf2ffc4, 0x9be86e, 0x45a63f, 0x1f5f2a];
export const WATER = [0xffffff, 0xaeeaff, 0x45abff, 0x1f55b8];
export const EARTH = [0xf0dcb4, 0xbf9563, 0x7a5532, 0x3d2a18];
export const WIND = [0xffffff, 0xe2fff6, 0xa8ecd6, 0x62c2a9];
export const ARCANE = [0xffffff, 0xd4c8ff, 0x8a7cff, 0x3f33b5];
export const POISON = [0xf2ffc0, 0xb2e65a, 0x74962e, 0x33421a];
export const HEAL = [0xffffff, 0xd9ffd0, 0x7ef08a, 0x2fae5a];
export const PINK = [0xffffff, 0xffc4e6, 0xff6fb8, 0xc22d7d];
export const STEEL = [0xffffff, 0xe6eef8, 0xa9bccf];
export const BLOOD = [0xffd0d0, 0xff4a4a, 0x9a0f1a];

export const SCHOOL_COLOUR = {
  black: 0xa45cff,
  blue: 0x6f8cff,
  green: 0x6fd36a,
  red: 0xff7a35,
  white: 0xffe39a
};

export const DAMAGE_COLOUR = {
  fire: 0xff7a2a,
  cold: 0x7fd8ff,
  electric: 0xfff27a,
  dark: 0xa45cff,
  holy: 0xffe39a,
  blunt: 0xf0e6d8,
  piercing: 0xe6eef8,
  slashing: 0xffffff,
  unaspected: 0xffffff
};

export const DAMAGE_RAMP = {
  fire: FIRE,
  cold: ICE,
  electric: ELEC,
  dark: DARK,
  holy: HOLY,
  blunt: EARTH,
  piercing: STEEL,
  slashing: STEEL,
  unaspected: STEEL
};
