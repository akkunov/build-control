// A unit is a single accounting basis. No implicit package conversions.
export const units = {
  pc: { symbol: "шт", scale: 0, ru: "Штука", ky: "Даана" },
  kg: { symbol: "кг", scale: 3, ru: "Килограмм", ky: "Килограмм" },
  g: { symbol: "г", scale: 3, ru: "Грамм", ky: "Грамм" },
  ton: { symbol: "т", scale: 3, ru: "Тонна", ky: "Тонна" },
  m: { symbol: "м", scale: 3, ru: "Метр", ky: "Метр" },
  cm: { symbol: "см", scale: 2, ru: "Сантиметр", ky: "Сантиметр" },
  mm: { symbol: "мм", scale: 2, ru: "Миллиметр", ky: "Миллиметр" },
  km: { symbol: "км", scale: 3, ru: "Километр", ky: "Километр" },
  m2: { symbol: "м²", scale: 3, ru: "Квадратный метр", ky: "Чарчы метр" },
  m3: { symbol: "м³", scale: 3, ru: "Кубический метр", ky: "Куб метр" },
  ha: { symbol: "га", scale: 4, ru: "Гектар", ky: "Гектар" },
  l: { symbol: "л", scale: 3, ru: "Литр", ky: "Литр" },
  ml: { symbol: "мл", scale: 0, ru: "Миллилитр", ky: "Миллилитр" },
  set: { symbol: "компл.", scale: 0, ru: "Комплект", ky: "Топтом" },
  pair: { symbol: "пар.", scale: 0, ru: "Пара", ky: "Жуп" },
  roll: { symbol: "рул.", scale: 0, ru: "Рулон", ky: "Түрмөк" },
  sheet: { symbol: "лист", scale: 0, ru: "Лист", ky: "Барак" },
  bag: { symbol: "меш.", scale: 0, ru: "Мешок", ky: "Кап" },
  pack: { symbol: "упак.", scale: 0, ru: "Упаковка", ky: "Таңгак" },
  box: { symbol: "кор.", scale: 0, ru: "Коробка", ky: "Куту" },
  pail: { symbol: "вед.", scale: 0, ru: "Ведро", ky: "Чака" },
  can: { symbol: "кан.", scale: 0, ru: "Канистра", ky: "Канистр" },
  bottle: { symbol: "бут.", scale: 0, ru: "Бутылка", ky: "Бөтөлкө" },
  cylinder: { symbol: "бал.", scale: 0, ru: "Баллон", ky: "Баллон" },
  tube: { symbol: "туб.", scale: 0, ru: "Туба", ky: "Түтүкчө" },
  coil: { symbol: "бух.", scale: 0, ru: "Бухта", ky: "Ором" },
  reel: { symbol: "кат.", scale: 0, ru: "Катушка", ky: "Түрмөкчө" },
  bundle: { symbol: "связ.", scale: 0, ru: "Связка", ky: "Боо" },
  pallet: { symbol: "подд.", scale: 0, ru: "Поддон", ky: "Түпкүч" },
  drum: { symbol: "боч.", scale: 0, ru: "Бочка", ky: "Бочка" },
  cassette: { symbol: "касс.", scale: 0, ru: "Кассета", ky: "Кассета" },
  kit: { symbol: "наб.", scale: 0, ru: "Набор", ky: "Жыйнак" },
} as const;
export type Unit = keyof typeof units;
export type Section = {
  code: string;
  kind: "MATERIAL" | "SUPPLY" | "EQUIPMENT";
  ru: string;
  ky: string;
  // The optional list contains only explicitly selected size/grade tokens.
  // Each token replaces the same # in both languages, never a Cartesian product.
  items: readonly (readonly [
    family: string,
    unit: Unit,
    ru: string,
    ky: string,
    specs?: string,
  ])[];
};
