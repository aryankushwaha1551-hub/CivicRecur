import type { Department, District, Language } from './contracts.ts';

export function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\u200b-\u200d\ufeff]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().replace(/\s+/gu, ' ');
}

export function departmentHint(value: string): Department | null {
  if (!value.trim()) return null;
  const terms: Record<string, Department> = {
    water: 'water', 'water supply': 'water', जल: 'water', जलापूर्ति: 'water', पानी: 'water',
    electricity: 'electricity', power: 'electricity', बिजली: 'electricity', विद्युत: 'electricity',
    roads: 'roads', road: 'roads', 'public works': 'roads', सड़क: 'roads', सड़क: 'roads', सड़कें: 'roads',
    sanitation: 'sanitation', स्वच्छता: 'sanitation', सफाई: 'sanitation'
  };
  return Object.hasOwn(terms, normalize(value)) ? terms[normalize(value)]! : 'unknown';
}
export function districtOf(value: string): District {
  switch (normalize(value)) {
    case 'bhopal': case 'भोपाल': return 'Bhopal';
    case 'indore': case 'इंदौर': return 'Indore';
    case 'sehore': case 'सीहोर': return 'Sehore';
    default: return 'Other';
  }
}
export function estimateLanguage(text: string): Language {
  const devanagari = /\p{Script=Devanagari}/u.test(text);
  const latin = /\p{Script=Latin}/u.test(text);
  if (devanagari && latin) return 'mixed';
  if (devanagari) return 'hi';
  return latin ? 'en' : 'unknown';
}
