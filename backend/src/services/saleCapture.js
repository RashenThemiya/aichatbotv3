const SaleRequest = require("../models/SaleRequest");
const { detectLanguage } = require("./language");

const SALE_TRIGGER_PATTERN =
  /\b(order|buy|purchase|book|booking|reserve|reservation|place an order|i want to buy|i need to buy)\b|(?:ඇණවුමක්|ඇණවුම්|මිලදී\s+ගන්න|ගන්න\s+(?:ඕන|අවශ්‍යයි))|\b(?:order\s+ekak|miladi\s+ganna|ganna\s+(?:oni|onee|one)|book\s+karanna)\b/iu;
const YES_PATTERN = /^(?:yes|y|ok|okay|confirm|confirmed|sure|correct|go ahead|ඔව්|හරි|තහවුරුයි|ow|hari)$/iu;
const NO_PATTERN = /^(?:no|n|නැහැ|නෑ|එපා|naha|nae|epa)$/iu;
const RESTART_PATTERN = /^(?:change|edit|restart|නැවත|වෙනස් කරන්න|ayeth)$/iu;
const CANCEL_PATTERN = /^(?:cancel|stop|exit|nevermind|never mind|අවලංගු|නවත්වන්න|එපා|awalangu|nawaththanna|epa)$/iu;
const SKIP_PATTERN = /^(?:skip|none|no note|no notes|na|n\/a|නැහැ|නෑ|කිසිවක් නැහැ|naha|nae|mukuth naha)$/iu;
const NEGATED_SALE_PATTERN =
  /\b(?:i\s+)?(?:do\s*n[o']?t|don'?t|no|not)\s+(?:need|nee\s*d|want)\s+to\s+(?:order|buy|purchase|book)\b|(?:ගන්න|ඇණවුම් කරන්න)\s+(?:එපා|අවශ්‍ය නැහැ)|\b(?:ganna|order karanna)\s+(?:epa|one naha)\b/iu;
const LEAVE_SALE_PATTERN =
  /\b(?:don'?t|do not|not)\s+(?:want|need)\s+to\s+(?:order|buy|purchase|book)\b|\bnot\s+(?:an?\s+)?order\b|^(?:no[,.!]?\s+)?(?:just\s+)?(?:i\s*n?need|i\s+want|need|want)\s+to\s+(?:know|ask)\b|(?:මට|මම).*(?:දැනගන්න|අහන්න).*(?:ඕන|අවශ්‍යයි)|\bmata\b.*\b(?:danaganna|ahanna)\b.*\b(?:oni|onee|one)\b/iu;
const QUESTION_PATTERN =
  /^(?:(?:please|pls|plz|plaes)\s+)?(?:answer|explain|tell\s+me)\b|^(?:what|why|how|when|where|which|who|can|could|would|should|do|does|is|are)\b|^(?:මොකක්|මොනවා|ඇයි|කොහොමද|කවදා|කොහෙද|කවුද|පුළුවන්ද|කියන්න)|^(?:mokak|monawada|ai|kohomada|kawadada|koheda|kawda|puluwanda|kiyanna)\b/iu;
const GREETING_PATTERN = /^(?:(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|ayubowan|kohomada)\b|(?:ආයුබෝවන්|හෙලෝ|හායි|කොහොමද))[!.?]*$/iu;
const QUANTITY_PATTERN =
  /(?:\b\d+(?:\.\d+)?\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|single|pair|couple|eka|dekak|thunak|hatharak|pahak|dahayak)\b|(?:එකක්|දෙකක්|තුනක්|හතරක්|පහක්|හයක්|හතක්|අටක්|නවයක්|දහයක්|දුසිමක්))/iu;

const COPY = {
  en: {
    cancelled: "Sale request cancelled. You can ask another question anytime.",
    item: "Great. What product or service would you like to buy?",
    quantity: "How many do you need? You can type quantity or package details.",
    name: "Please share your name.",
    phone: "Please share your phone number for confirmation.",
    location: "Please share delivery address or service location.",
    note: "Any extra note? Reply SKIP if none.",
    exitHint: "Reply CANCEL at any time to leave ordering.",
    invalidItem: "Please enter the product or service name, or reply CANCEL to leave ordering.",
    invalidQuantity: "Please enter a valid quantity, for example 1, 2, or one dozen. Reply CANCEL to leave ordering.",
    invalidName: "Please enter a valid name, or reply CANCEL to leave ordering.",
    invalidPhone: "Please enter a valid phone number with 7 to 15 digits, or reply CANCEL to leave ordering.",
    invalidLocation: "Please enter a valid delivery address or service location, or reply CANCEL to leave ordering.",
    confirmed: "Thank you. Your request is confirmed and sent to the business owner. They will contact you soon.",
    notSubmitted: "Request not submitted. The sale request was cancelled. You can ask another question anytime.",
    restart: "No problem. Let us start again. What product or service do you need?",
    confirmInstruction: "Reply YES to confirm, NO to cancel, or RESTART to enter the details again.",
  },
  si: {
    cancelled: "විකුණුම් ඉල්ලීම අවලංගු කළා. දැන් ඔබට වෙනත් ප්‍රශ්නයක් අහන්න පුළුවන්.",
    item: "හොඳයි. ඔබ මිලදී ගැනීමට කැමති භාණ්ඩය හෝ සේවාව මොකක්ද?",
    quantity: "ඔබට කොපමණ ප්‍රමාණයක් අවශ්‍යද? ප්‍රමාණය හෝ පැකේජ විස්තර සඳහන් කරන්න.",
    name: "කරුණාකර ඔබගේ නම සඳහන් කරන්න.",
    phone: "තහවුරු කිරීම සඳහා ඔබගේ දුරකථන අංකය සඳහන් කරන්න.",
    location: "බෙදාහැරීමේ ලිපිනය හෝ සේවා ස්ථානය සඳහන් කරන්න.",
    note: "අමතර සටහනක් තිබේද? නැත්නම් SKIP ලෙස පිළිතුරු දෙන්න.",
    exitHint: "ඇණවුමෙන් ඉවත් වීමට ඕනෑම වෙලාවක CANCEL ලෙස පිළිතුරු දෙන්න.",
    invalidItem: "කරුණාකර භාණ්ඩයේ හෝ සේවාවේ නම සඳහන් කරන්න. ඉවත් වීමට CANCEL ලෙස පිළිතුරු දෙන්න.",
    invalidQuantity: "කරුණාකර 1, 2 හෝ දුසිමක් වැනි වලංගු ප්‍රමාණයක් සඳහන් කරන්න.",
    invalidName: "කරුණාකර වලංගු නමක් සඳහන් කරන්න.",
    invalidPhone: "කරුණාකර ඉලක්කම් 7 සිට 15 දක්වා ඇති වලංගු දුරකථන අංකයක් සඳහන් කරන්න.",
    invalidLocation: "කරුණාකර වලංගු බෙදාහැරීමේ ලිපිනයක් හෝ සේවා ස්ථානයක් සඳහන් කරන්න.",
    confirmed: "ස්තුතියි. ඔබගේ ඉල්ලීම තහවුරු කර ව්‍යාපාරික අයිතිකරු වෙත යවා ඇත. ඔවුන් ඉක්මනින් ඔබව සම්බන්ධ කරගනීවි.",
    notSubmitted: "ඉල්ලීම යවා නැහැ. විකුණුම් ඉල්ලීම අවලංගු කළා. දැන් වෙනත් ප්‍රශ්නයක් අහන්න පුළුවන්.",
    restart: "ප්‍රශ්නයක් නැහැ. නැවත පටන් ගනිමු. ඔබට අවශ්‍ය භාණ්ඩය හෝ සේවාව මොකක්ද?",
    confirmInstruction: "තහවුරු කිරීමට YES, අවලංගු කිරීමට NO, හෝ විස්තර නැවත ඇතුළත් කිරීමට RESTART ලෙස පිළිතුරු දෙන්න.",
  },
};

const STEP_LABELS = {
  item: "item",
  quantity: "quantity",
  name: "name",
  phone: "phone",
  location: "location",
  note: "note",
  confirmation: "confirmation",
};

function ensureSaleCaptureState(conversation) {
  const current = conversation.saleCapture || {};
  const draft = current.draft || {};

  conversation.saleCapture = {
    status: current.status || "idle",
    step: current.step || null,
    language: current.language || "en",
    draft: {
      requestedItem: draft.requestedItem || "",
      quantity: draft.quantity || "",
      customerName: draft.customerName || "",
      customerPhone: draft.customerPhone || "",
      customerEmail: draft.customerEmail || "",
      deliveryLocation: draft.deliveryLocation || "",
      note: draft.note || "",
    },
  };

  return conversation.saleCapture;
}

function resetSaleCapture(conversation) {
  conversation.saleCapture = {
    status: "idle",
    step: null,
    language: "en",
    draft: {},
  };
}

function isSaleIntent(text) {
  return !NEGATED_SALE_PATTERN.test(text || "") && SALE_TRIGGER_PATTERN.test(text || "");
}

function shouldLeaveSaleCapture(text) {
  return (
    NEGATED_SALE_PATTERN.test(text || "") ||
    LEAVE_SALE_PATTERN.test(text || "") ||
    QUESTION_PATTERN.test(text || "")
  );
}

function isValidItem(text) {
  const value = String(text || "").trim();
  return value.length >= 2 && /[\p{L}\p{N}]/u.test(value) && !GREETING_PATTERN.test(value);
}

function isValidQuantity(text) {
  return QUANTITY_PATTERN.test(String(text || "").trim());
}

function isValidName(text) {
  const value = String(text || "").trim();
  return (
    value.length >= 2 &&
    value.length <= 100 &&
    /\p{L}/u.test(value) &&
    !GREETING_PATTERN.test(value) &&
    !QUESTION_PATTERN.test(value)
  );
}

function isValidPhone(text) {
  const value = String(text || "").trim();
  if (!/^\+?[0-9][0-9\s().-]*$/.test(value)) return false;
  const digitCount = (value.match(/\d/g) || []).length;
  return digitCount >= 7 && digitCount <= 15;
}

function isValidLocation(text) {
  const value = String(text || "").trim();
  return value.length >= 3 && /[\p{L}\p{N}]/u.test(value) && !GREETING_PATTERN.test(value);
}

function extractItemCandidate(text) {
  const value = String(text || "").trim();
  if (!value) return "";

  const sinhalaCandidate = value.match(
    /^මට\s+(.+?)\s+(?:මිලදී\s+ගන්න|ගන්න)\s+(?:ඕන|අවශ්‍යයි)$/u
  );
  if (sinhalaCandidate) return sinhalaCandidate[1].trim();

  const singlishCandidate = value.match(
    /^mata\s+(.+?)\s+(?:miladi\s+ganna|ganna)\s+(?:oni|onee|one)$/i
  );
  if (singlishCandidate) return singlishCandidate[1].trim();

  const cleaned = value
    .replace(/^(i\s+(want|need)\s+to\s+(buy|order|book)\s*)/i, "")
    .replace(/^(can\s+i\s+(buy|order)\s*)/i, "")
    .replace(/^(please\s+)?(order|book)\s*/i, "")
    .trim();

  if (!cleaned || cleaned.length < 2) return "";
  return cleaned;
}

function buildConfirmationText(draft, language = "en") {
  if (language === "si") {
    return [
      "කරුණාකර ඔබගේ ඉල්ලීමේ විස්තර තහවුරු කරන්න:",
      `- භාණ්ඩය හෝ සේවාව: ${draft.requestedItem}`,
      `- ප්‍රමාණය: ${draft.quantity}`,
      `- නම: ${draft.customerName}`,
      `- දුරකථනය: ${draft.customerPhone}`,
      `- බෙදාහැරීමේ ලිපිනය හෝ ස්ථානය: ${draft.deliveryLocation}`,
      `- අමතර සටහන: ${draft.note || "-"}`,
      COPY.si.confirmInstruction,
    ].join("\n");
  }
  return [
    "Please confirm your request details:",
    `- Item or service: ${draft.requestedItem}`,
    `- Quantity: ${draft.quantity}`,
    `- Name: ${draft.customerName}`,
    `- Phone: ${draft.customerPhone}`,
    `- Delivery or location: ${draft.deliveryLocation}`,
    `- Note: ${draft.note || "-"}`,
    "Reply YES to confirm, NO to cancel, or RESTART to enter the details again.",
  ].join("\n");
}

function hasRequiredDraftFields(draft) {
  return Boolean(
    String(draft?.requestedItem || "").trim() &&
      String(draft?.quantity || "").trim() &&
      String(draft?.deliveryLocation || "").trim()
  );
}

function askNextQuestion(step, language = "en") {
  const copy = COPY[language] || COPY.en;
  if (step === STEP_LABELS.item) {
    return copy.item;
  }
  if (step === STEP_LABELS.quantity) {
    return copy.quantity;
  }
  if (step === STEP_LABELS.name) {
    return copy.name;
  }
  if (step === STEP_LABELS.phone) {
    return copy.phone;
  }
  if (step === STEP_LABELS.location) {
    return copy.location;
  }
  if (step === STEP_LABELS.note) {
    return copy.note;
  }
  return "";
}

async function processSaleCaptureTurn({
  conversation,
  message,
  companyId,
  channel,
  customer = {},
}) {
  const text = String(message || "").trim();
  const capture = ensureSaleCaptureState(conversation);

  if (!text) {
    return { handled: false };
  }

  capture.language = detectLanguage(text, capture.language);
  const language = capture.language;
  const copy = COPY[language] || COPY.en;

  if (capture.status === "idle" && !isSaleIntent(text)) {
    return { handled: false };
  }

  if (CANCEL_PATTERN.test(text)) {
    resetSaleCapture(conversation);
    return {
      handled: true,
      answer: copy.cancelled,
      saleRequest: null,
      captureStep: null,
    };
  }

  if (
    capture.status !== "idle" &&
    capture.step !== STEP_LABELS.confirmation &&
    !(capture.step === STEP_LABELS.note && SKIP_PATTERN.test(text)) &&
    NO_PATTERN.test(text)
  ) {
    resetSaleCapture(conversation);
    return {
      handled: true,
      answer: copy.cancelled,
      saleRequest: null,
      captureStep: null,
    };
  }

  // A customer can ask a normal support question at any point. End the draft
  // and let the same message continue through the regular RAG pipeline.
  if (capture.status !== "idle" && shouldLeaveSaleCapture(text)) {
    resetSaleCapture(conversation);
    return { handled: false, exitedSaleCapture: true };
  }

  if (capture.status === "idle") {
    const itemCandidate = extractItemCandidate(text);

    capture.status = "collecting";
    capture.step = itemCandidate ? STEP_LABELS.quantity : STEP_LABELS.item;
    capture.draft.requestedItem = itemCandidate || "";
    capture.draft.customerName = customer.name || conversation.customerName || "";
    capture.draft.customerPhone = customer.phone || conversation.customerPhone || "";
    capture.draft.customerEmail = customer.email || conversation.customerEmail || "";

    return {
      handled: true,
      answer: itemCandidate
        ? `${language === "si" ? "හොඳ තේරීමක්." : "Great choice."} ${copy.quantity} ${copy.exitHint}`
        : `${askNextQuestion(STEP_LABELS.item, language)} ${copy.exitHint}`,
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.item) {
    if (!isValidItem(text)) {
      return {
        handled: true,
        answer: copy.invalidItem,
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.requestedItem = text;
    capture.step = STEP_LABELS.quantity;
    return {
      handled: true,
      answer: askNextQuestion(capture.step, language),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.quantity) {
    if (!isValidQuantity(text)) {
      return {
        handled: true,
        answer: copy.invalidQuantity,
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.quantity = text;
    capture.step = capture.draft.customerName ? STEP_LABELS.phone : STEP_LABELS.name;
    return {
      handled: true,
      answer: askNextQuestion(capture.step, language),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.name) {
    if (!isValidName(text)) {
      return {
        handled: true,
        answer: copy.invalidName,
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.customerName = text;
    conversation.customerName = text;
    capture.step = capture.draft.customerPhone ? STEP_LABELS.location : STEP_LABELS.phone;
    return {
      handled: true,
      answer: askNextQuestion(capture.step, language),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.phone) {
    if (!isValidPhone(text)) {
      return {
        handled: true,
        answer: copy.invalidPhone,
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.customerPhone = text;
    conversation.customerPhone = text;
    capture.step = STEP_LABELS.location;
    return {
      handled: true,
      answer: askNextQuestion(capture.step, language),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.location) {
    if (!isValidLocation(text)) {
      return {
        handled: true,
        answer: copy.invalidLocation,
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.deliveryLocation = text;
    capture.step = STEP_LABELS.note;
    return {
      handled: true,
      answer: askNextQuestion(capture.step, language),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.note) {
    capture.draft.note = SKIP_PATTERN.test(text) ? "" : text;
    capture.step = STEP_LABELS.confirmation;
    return {
      handled: true,
      answer: buildConfirmationText(capture.draft, language),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.confirmation) {
    if (YES_PATTERN.test(text)) {
      if (!hasRequiredDraftFields(capture.draft)) {
        capture.status = "collecting";
        capture.step = STEP_LABELS.item;
        return {
          handled: true,
          answer:
            language === "si"
              ? "ඉල්ලීමේ සමහර විස්තර අඩුයි. නැවත පටන් ගනිමු. ඔබට අවශ්‍ය භාණ්ඩය හෝ සේවාව මොකක්ද?"
              : "Some request details are missing. Let us restart. What product or service do you need?",
          saleRequest: null,
          captureStep: capture.step,
        };
      }

      const saleRequest = await SaleRequest.create({
        companyId,
        conversationId: conversation._id,
        sessionId: conversation.sessionId,
        channel: channel || conversation.channel || "web",
        customerName: capture.draft.customerName || conversation.customerName || "",
        customerPhone: capture.draft.customerPhone || conversation.customerPhone || "",
        customerEmail: capture.draft.customerEmail || conversation.customerEmail || "",
        requestedItem: capture.draft.requestedItem,
        quantity: capture.draft.quantity,
        deliveryLocation: capture.draft.deliveryLocation,
        note: capture.draft.note || "",
      });

      resetSaleCapture(conversation);

      return {
        handled: true,
        answer: copy.confirmed,
        saleRequest,
        captureStep: null,
      };
    }

    if (NO_PATTERN.test(text)) {
      resetSaleCapture(conversation);

      return {
        handled: true,
        answer: copy.notSubmitted,
        saleRequest: null,
        captureStep: null,
      };
    }

    if (RESTART_PATTERN.test(text)) {
      capture.status = "collecting";
      capture.step = STEP_LABELS.item;
      capture.draft.requestedItem = "";
      capture.draft.quantity = "";
      capture.draft.deliveryLocation = "";
      capture.draft.note = "";

      return {
        handled: true,
        answer: copy.restart,
        saleRequest: null,
        captureStep: capture.step,
      };
    }

    return {
      handled: true,
      answer: copy.confirmInstruction,
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  return { handled: false };
}

module.exports = {
  processSaleCaptureTurn,
};
