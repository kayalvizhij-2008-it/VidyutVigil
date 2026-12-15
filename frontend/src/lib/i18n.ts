export type Lang = "en" | "od" | "hi";

export const LANG_LABELS: Record<Lang, string> = { en: "EN", od: "ଓଡ଼ିଆ", hi: "हिन्दी" };

const DICT: Record<string, Record<Lang, string>> = {
  "nav.landing": { en: "Landing", od: "ଲ୍ୟାଣ୍ଡିଂ", hi: "लैंडिंग" },
  "nav.overview": { en: "Command Overview", od: "କମାଣ୍ଡ ଓଭରଭିଉ", hi: "कमांड ओवरव्यू" },
  "nav.dispatch": { en: "Dispatch Optimiser", od: "ଡିସ୍ପାଚ୍ ଅପ୍ଟିମାଇଜର", hi: "डिस्पैच ऑप्टिमाइज़र" },
  "nav.twin": { en: "Digital Twin Studio", od: "ଡିଜିଟାଲ ଟ୍ୱିନ", hi: "डिजिटल ट्विन" },
  "nav.simulator": { en: "Model & ROI Lab", od: "ମଡେଲ ଓ ଆରଓଆଇ", hi: "मॉडल और आरओआई" },
  "nav.outages": { en: "Outage Correlation", od: "ଆଉଟେଜ ସହସମ୍ବନ୍ଧ", hi: "आउटेज सहसंबंध" },
  "nav.sla": { en: "Division SLA", od: "ଡିଭିଜନ ଏସଏଲଏ", hi: "डिवीजन एसएलए" },
  "nav.gov": { en: "Governance", od: "ଗଭର୍ନାନ୍ସ", hi: "गवर्नेंस" },
  "nav.field": { en: "Field Check-in", od: "ଫିଲ୍ଡ ଚେକ-ଇନ", hi: "फील्ड चेक-इन" },
};

export function t(key: string, lang: Lang): string {
  return DICT[key]?.[lang] ?? DICT[key]?.en ?? key;
}

export function getLang(): Lang {
  if (typeof window === "undefined") return "en";
  return (localStorage.getItem("vv_lang") as Lang) || "en";
}

export function setLang(lang: Lang) {
  if (typeof window !== "undefined") localStorage.setItem("vv_lang", lang);
}
