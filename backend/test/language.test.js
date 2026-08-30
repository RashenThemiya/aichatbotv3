const test = require("node:test");
const assert = require("node:assert/strict");

const { detectLanguage } = require("../src/services/language");
const { getSmallTalkReply } = require("../src/services/smallTalk");

test("detects Sinhala script", () => {
  assert.equal(detectLanguage("මේ කේක් එකේ මිල කීයද?"), "si");
});

test("detects common Singlish", () => {
  assert.equal(detectLanguage("mata cake ekak ganna oni"), "si");
});

test("keeps ordinary English as English", () => {
  assert.equal(detectLanguage("What cakes do you sell?"), "en");
});

test("replies to Sinhala greeting in Sinhala", () => {
  assert.match(getSmallTalkReply("ආයුබෝවන්"), /ආයුබෝවන්/u);
  assert.match(getSmallTalkReply("kohomada"), /ආයුබෝවන්/u);
});
