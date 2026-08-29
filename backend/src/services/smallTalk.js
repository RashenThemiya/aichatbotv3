const GREETING =
  /^(hi+!?|hey+!?|hello+!?|howdy|good\s+(morning|evening|afternoon)|greetings|how\s+are\s+you)\s*$/i;
const THANKS = /^(thanks?|thank\s+you|thx|ty)\s*$/i;
const GOODBYE = /^(bye+!?|goodbye|see\s+you|see\s+ya|cya)\s*$/i;
const SINHALA_GREETING = /^(?:ආයුබෝවන්|හෙලෝ|හායි|කොහොමද|සුබ\s+(?:උදෑසනක්|සන්ධ්‍යාවක්))\s*[!?.]*$/u;
const SINGLISH_GREETING = /^(?:ayubowan|kohomada)\s*[!?.]*$/i;
const SINHALA_THANKS = /^(?:ස්තුතියි|බොහොම\s+ස්තුතියි)\s*[!?.]*$/u;
const SINGLISH_THANKS = /^(?:sthuthi|stuti|bohoma\s+sthuthi)\s*[!?.]*$/i;
const SINHALA_GOODBYE = /^(?:ගිහින්\s+එන්නම්|නැවත\s+හමුවෙමු|සුබ\s+දවසක්)\s*[!?.]*$/u;
const INTRODUCTION_PATTERNS = [
  /^(?:(?:(?:hi+|hey+|hello+|good\s+(?:morning|afternoon|evening))[,\s]+)+)?(?:(?:i\s*am|i['’]?m|iam|this\s+is)\s+|my\s+name(?:\s+is)?\s+)([a-z][a-z .'-]{0,49})$/i,
  /^([a-z][a-z .'-]{0,49}?)\s+is\s+my\s+name$/i,
  /^([a-z][a-z .'-]{0,49}?)\s+my\s+name$/i,
  /^(?:call\s+me|you\s+can\s+call\s+me)\s+([a-z][a-z .'-]{0,49})$/i,
];
const NON_NAME_WORDS = new Set([
  "having", "looking", "trying", "using", "unable", "facing",
  "experiencing", "interested", "searching", "asking", "getting",
]);

function normalizeForMatch(text) {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[!?.]+$/g, "")
    .replace(/\bgud\b|\bgd\b/g, "good")
    .replace(/\bmorn(?:in|ing)?\b|\bmoring\b|\bmrning\b/g, "morning")
    .replace(/\baft(?:ernoon)?\b/g, "afternoon")
    .replace(/\bevning\b|\bevenin\b/g, "evening")
    .replace(/\bhelo+\b|\bhllo\b/g, "hello")
    .replace(/\bhw\s+r\s+u\b|\bhow\s+r\s+u\b/g, "how are you")
    .replace(/\bthanx\b|\bthnks\b|\btnx\b/g, "thanks")
    .replace(/\bgudbye\b/g, "goodbye");
}

function getSmallTalkReply(message) {
  const text = normalizeForMatch(message);
  if (!text) return null;

  if (SINHALA_GREETING.test(text) || SINGLISH_GREETING.test(text)) {
    return "ආයුබෝවන්! අද ඔබට උදව් කරන්නේ කොහොමද? අපගේ සහාය ලේඛන පිළිබඳ ඕනෑම දෙයක් අහන්න.";
  }

  if (SINHALA_THANKS.test(text) || SINGLISH_THANKS.test(text)) {
    return "ඔබව සාදරයෙන් පිළිගන්නවා! තවත් උදව්වක් අවශ්‍ය නම් මට කියන්න.";
  }

  if (SINHALA_GOODBYE.test(text)) {
    return "සුබ දවසක්! උදව්වක් අවශ්‍ය වූ විට නැවත පණිවිඩයක් එවන්න.";
  }

  const introduction = INTRODUCTION_PATTERNS
    .map((pattern) => text.match(pattern))
    .find(Boolean);
  if (introduction) {
    const name = introduction[1].trim().replace(/\s+/g, " ");
    const firstWord = name.split(" ")[0].toLowerCase();
    if (!NON_NAME_WORDS.has(firstWord) && name.split(" ").length <= 4) {
      const displayName = name.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
      return `Nice to meet you, ${displayName}! How can I help you today?`;
    }
  }

  if (GREETING.test(text)) {
    if (/^how\s+are\s+you/i.test(text)) {
      return "I'm doing well, thank you! How can I help you today?";
    }
    return "Hello! How can I help you today? Ask me anything from our support documents.";
  }

  if (THANKS.test(text)) {
    return "You're welcome! Let me know if you need anything else.";
  }

  if (GOODBYE.test(text)) {
    return "Goodbye! Feel free to message again if you need help.";
  }

  return null;
}

module.exports = { getSmallTalkReply };
