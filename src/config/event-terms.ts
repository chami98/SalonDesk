import type { Language } from "./message-templates";

/** A starting point only; each salon edits it, ideally with legal advice. */
export const DEFAULT_TERMS: Record<Language, string> = {
  en: "1. The date is reserved once the advance is received.\n2. The balance is due before the event.\n3. The advance is not returned if the booking is cancelled within 30 days of the event.\n4. Extra people and services are charged separately.\n5. Transport and waiting time at the venue may be charged.",
  si: "1. අත්තිකාරම් මුදල ලැබුණු පසු දිනය වෙන් කෙරේ.\n2. ඉතිරි මුදල උත්සවයට පෙර ගෙවිය යුතුය.\n3. උත්සවයට දින 30ක් ඇතුළත අවලංගු කළහොත් අත්තිකාරම් ආපසු නොදෙනු ලැබේ.\n4. අමතර පුද්ගලයන් සහ සේවා වෙනම අය කෙරේ.\n5. ප්‍රවාහන සහ රැඳී සිටීමේ කාලය සඳහා ගාස්තු අය විය හැක.",
  ta: "1. முன்பணம் கிடைத்ததும் தேதி ஒதுக்கப்படும்.\n2. மீதித் தொகை நிகழ்வுக்கு முன் செலுத்தப்பட வேண்டும்.\n3. நிகழ்வுக்கு 30 நாட்களுக்குள் ரத்துசெய்தால் முன்பணம் திருப்பித் தரப்படாது.\n4. கூடுதல் நபர்களுக்கும் சேவைகளுக்கும் தனிக் கட்டணம்.\n5. போக்குவரத்து மற்றும் காத்திருப்பு நேரத்திற்குக் கட்டணம் இருக்கலாம்.",
};
