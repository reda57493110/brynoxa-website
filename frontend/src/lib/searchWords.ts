/**
 * Shop search: words that mean the same thing, in English, French, Arabic and Darija (Arabic and
 * Latin letters). Typing one finds products written with any of them: "screen", "écran" or "شاشة"
 * find the Monitors category and every monitor. Mirror of backend/src/utils/searchWords.ts — keep both
 * copies in sync.
 */
export const SEARCH_SYNONYMS: string[][] = [
  ['monitor', 'monitors', 'screen', 'screens', 'display', 'ecran', 'écran', 'ecrans', 'écrans', 'moniteur', 'moniteurs', 'شاشة', 'شاشه', 'شاشات', 'chacha'],
  ['laptop', 'laptops', 'notebook', 'portable', 'portables', 'لابتوب', 'لابطوب', 'حاسوب محمول', 'pc portable'],
  ['desktop', 'computer', 'ordinateur', 'ordinateurs', 'كمبيوتر', 'حاسوب', 'بيسي'],
  ['gaming', 'gamer', 'gamers', 'jeu', 'jeux', 'ألعاب', 'العاب', 'قيمينق', 'گيمينغ'],
  ['mouse', 'mice', 'souris', 'sourie', 'فأرة', 'فارة', 'ماوس', 'فأر'],
  ['keyboard', 'keyboards', 'clavier', 'claviers', 'كيبورد', 'كلافيي', 'لوحة المفاتيح'],
  ['headphones', 'headphone', 'headset', 'headsets', 'earbuds', 'earphones', 'casque', 'casques', 'ecouteurs', 'écouteurs', 'سماعة', 'سماعات', 'كاسك'],
  ['ram', 'memory', 'memoire', 'mémoire', 'ذاكرة', 'رام'],
  ['ssd', 'hdd', 'storage', 'disk', 'drive', 'disque', 'stockage', 'قرص', 'تخزين'],
  ['gpu', 'graphics', 'graphique', 'graphiques', 'vga', 'كرت الشاشة', 'بطاقة الرسومات'],
  ['cpu', 'processor', 'processeur', 'معالج', 'بروسيسور'],
  ['chair', 'chairs', 'chaise', 'chaises', 'fauteuil', 'كرسي', 'كراسي'],
  ['speaker', 'speakers', 'enceinte', 'enceintes', 'baffle', 'baffles', 'مكبر الصوت', 'سبيكر'],
  ['webcam', 'camera', 'caméra', 'كاميرا'],
  ['charger', 'chargeur', 'شاحن', 'شارجور'],
  ['bag', 'backpack', 'sac', 'sacoche', 'حقيبة', 'صاك'],
  ['accessories', 'accessory', 'accessoire', 'accessoires', 'إكسسوارات', 'اكسسوارات'],
  ['components', 'component', 'composant', 'composants', 'قطع', 'مكونات'],
]

/** Lower case, no accents: "Écran" and "ecran" are the same word. */
export function foldWord(word: string) {
  return word.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
}

const GROUP_OF = new Map<string, string[]>()
for (const group of SEARCH_SYNONYMS) for (const w of group) GROUP_OF.set(foldWord(w), group)

/**
 * Every way to write a typed word: its synonyms when it has some, otherwise the word itself
 * (with a simple plural cut: "laptops" → "laptop").
 */
export function searchAlternatives(word: string): string[] {
  const cut = (w: string) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w)
  const folded = foldWord(word)
  const group = GROUP_OF.get(folded) ?? GROUP_OF.get(cut(folded))
  // No synonyms: the word as typed and without accents (clé finds clé and cle)
  if (!group) return [...new Set([cut(word.toLowerCase()), cut(folded)])]
  // Both the written forms and their accent-free forms, so "ecran" finds "écran" and the reverse
  return [...new Set(group.flatMap((w) => [w.toLowerCase(), foldWord(w)]))]
}
