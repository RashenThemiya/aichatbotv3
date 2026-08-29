const SINHALA_SCRIPT_PATTERN = /[\u0D80-\u0DFF]/u;
const SINGLISH_PATTERN =
  /\b(?:mata|mage|mama|api|oya|oyage|mokak|monawada|kohomada|keeyada|kiyada|oni|onee|awashyai|ganna|karanna|denna|epa|naha|nae|ow|hari|ayeth|mukuth|lipinaya|nama)\b/i;

function isSinhalaMessage(text) {
  const value = String(text || "").trim();
  return SINHALA_SCRIPT_PATTERN.test(value) || SINGLISH_PATTERN.test(value);
}

function detectLanguage(text, fallback = "en") {
  return isSinhalaMessage(text) ? "si" : fallback === "si" ? "si" : "en";
}

module.exports = { detectLanguage, isSinhalaMessage };
