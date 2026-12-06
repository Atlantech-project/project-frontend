// Egypt's governorates by ISO 3166-2:EG code, so P-26 can show "Damietta" for "EG-DT".
// The API gives the code only (port-api.yaml PortProfile.governorate_code).
const GOVERNORATES = Object.freeze({
  ALX: ['Alexandria', 'الإسكندرية'],
  ASN: ['Aswan', 'أسوان'],
  AST: ['Asyut', 'أسيوط'],
  BA: ['Red Sea', 'البحر الأحمر'],
  BH: ['Beheira', 'البحيرة'],
  BNS: ['Beni Suef', 'بني سويف'],
  C: ['Cairo', 'القاهرة'],
  DK: ['Dakahlia', 'الدقهلية'],
  DT: ['Damietta', 'دمياط'],
  FYM: ['Faiyum', 'الفيوم'],
  GH: ['Gharbia', 'الغربية'],
  GZ: ['Giza', 'الجيزة'],
  IS: ['Ismailia', 'الإسماعيلية'],
  JS: ['South Sinai', 'جنوب سيناء'],
  KB: ['Qalyubia', 'القليوبية'],
  KFS: ['Kafr El Sheikh', 'كفر الشيخ'],
  KN: ['Qena', 'قنا'],
  LX: ['Luxor', 'الأقصر'],
  MN: ['Minya', 'المنيا'],
  MNF: ['Monufia', 'المنوفية'],
  MT: ['Matrouh', 'مطروح'],
  PTS: ['Port Said', 'بورسعيد'],
  SHG: ['Sohag', 'سوهاج'],
  SHR: ['Sharqia', 'الشرقية'],
  SIN: ['North Sinai', 'شمال سيناء'],
  SUZ: ['Suez', 'السويس'],
  WAD: ['New Valley', 'الوادي الجديد'],
})

// "EG-DT" or "DT" -> "Damietta" (or "دمياط"); an unknown code is shown as it is.
export function governorateName(code, locale = 'en') {
  if (!code) return '—'
  const names = GOVERNORATES[String(code).toUpperCase().replace(/^EG-/, '')]
  if (!names) return code
  return locale === 'ar' ? names[1] : names[0]
}
