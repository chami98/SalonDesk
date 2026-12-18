import type { Language } from "./message-templates";

export const CAMPAIGN_TEMPLATES: Record<"avurudu" | "christmas" | "deepavali" | "ramadan" | "wedding", Record<Language, string>> = {
  avurudu: {
    en: "Suba Aluth Avuruddak {name}! Book your Avurudu haircut and styling early.",
    si: "{name}, සුබ අලුත් අවුරුද්දක්! අවුරුදු වේලාවක් කලින්ම වෙන් කරගන්න.",
    ta: "{name}, இனிய புத்தாண்டு! உங்கள் புத்தாண்டு நேரத்தை முன்பதிவு செய்யுங்கள்.",
  },
  christmas: {
    en: "Merry Christmas {name}! Party-ready looks this season. Book your time now.",
    si: "{name}, සුබ නත්තලක්! ඔබේ වේලාව දැන්ම වෙන් කරගන්න.",
    ta: "{name}, இனிய கிறிஸ்துமஸ்! உங்கள் நேரத்தை இப்போதே பதிவு செய்யுங்கள்.",
  },
  deepavali: {
    en: "Happy Deepavali {name}! Look your best for the festival. Book now.",
    si: "{name}, සුබ දීපවාලියක්! ඔබේ වේලාව දැන්ම වෙන් කරගන්න.",
    ta: "{name}, இனிய தீபாவளி வாழ்த்துகள்! இப்போதே பதிவு செய்யுங்கள்.",
  },
  ramadan: {
    en: "Ramadan Mubarak {name}! Book your Eid grooming before the rush.",
    si: "{name}, රාමසාන් සුබ පැතුම්! කලින්ම වේලාවක් වෙන් කරගන්න.",
    ta: "{name}, ரமழான் முபாரக்! பெருநாளுக்கு முன்பே பதிவு செய்யுங்கள்.",
  },
  wedding: {
    en: "Wedding season is here, {name}. Ask about our bridal packages and trial sessions.",
    si: "{name}, මංගල සමය පැමිණ ඇත. අපගේ මනාලි පැකේජ ගැන විමසන්න.",
    ta: "{name}, திருமணக் காலம் வந்துவிட்டது. எங்கள் மணமகள் தொகுப்புகளைப் பற்றிக் கேளுங்கள்.",
  },
};
