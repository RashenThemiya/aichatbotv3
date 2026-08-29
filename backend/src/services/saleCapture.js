const SaleRequest = require("../models/SaleRequest");

const SALE_TRIGGER_PATTERN =
  /\b(order|buy|purchase|book|booking|reserve|reservation|place an order|i want to buy|i need to buy)\b/i;
const YES_PATTERN = /^(yes|y|ok|okay|confirm|confirmed|sure|correct|go ahead)$/i;
const NO_PATTERN = /^(no|n)$/i;
const RESTART_PATTERN = /^(change|edit|restart)$/i;
const CANCEL_PATTERN = /^(cancel|stop|exit|nevermind|never mind)$/i;
const SKIP_PATTERN = /^(skip|none|no note|no notes|na|n\/a)$/i;
const NEGATED_SALE_PATTERN =
  /\b(?:i\s+)?(?:do\s*n[o']?t|don'?t|no|not)\s+(?:need|nee\s*d|want)\s+to\s+(?:order|buy|purchase|book)\b/i;
const LEAVE_SALE_PATTERN =
  /\b(?:don'?t|do not|not)\s+(?:want|need)\s+to\s+(?:order|buy|purchase|book)\b|\bnot\s+(?:an?\s+)?order\b|^(?:no[,.!]?\s+)?(?:just\s+)?(?:i\s*n?need|i\s+want|need|want)\s+to\s+(?:know|ask)\b/i;
const QUESTION_PATTERN =
  /^(?:(?:please|pls|plz|plaes)\s+)?(?:answer|explain|tell\s+me)\b|^(?:what|why|how|when|where|which|who|can|could|would|should|do|does|is|are)\b/i;
const GREETING_PATTERN = /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening))\b[!.?]*$/i;
const QUANTITY_PATTERN =
  /(?:\b\d+(?:\.\d+)?\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|single|pair|couple)\b)/i;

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
  return value.length >= 2 && /[a-z]/i.test(value) && !GREETING_PATTERN.test(value);
}

function isValidQuantity(text) {
  return QUANTITY_PATTERN.test(String(text || "").trim());
}

function isValidName(text) {
  const value = String(text || "").trim();
  return (
    value.length >= 2 &&
    value.length <= 100 &&
    /[a-z]/i.test(value) &&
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
  return value.length >= 3 && /[a-z0-9]/i.test(value) && !GREETING_PATTERN.test(value);
}

function extractItemCandidate(text) {
  const value = String(text || "").trim();
  if (!value) return "";

  const cleaned = value
    .replace(/^(i\s+(want|need)\s+to\s+(buy|order|book)\s*)/i, "")
    .replace(/^(can\s+i\s+(buy|order)\s*)/i, "")
    .replace(/^(please\s+)?(order|book)\s*/i, "")
    .trim();

  if (!cleaned || cleaned.length < 2) return "";
  return cleaned;
}

function buildConfirmationText(draft) {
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

function askNextQuestion(step) {
  if (step === STEP_LABELS.item) {
    return "Great. What product or service would you like to buy?";
  }
  if (step === STEP_LABELS.quantity) {
    return "How many do you need? You can type quantity or package details.";
  }
  if (step === STEP_LABELS.name) {
    return "Please share your name.";
  }
  if (step === STEP_LABELS.phone) {
    return "Please share your phone number for confirmation.";
  }
  if (step === STEP_LABELS.location) {
    return "Please share delivery address or service location.";
  }
  if (step === STEP_LABELS.note) {
    return "Any extra note? Reply SKIP if none.";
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

  if (capture.status === "idle" && !isSaleIntent(text)) {
    return { handled: false };
  }

  if (CANCEL_PATTERN.test(text)) {
    resetSaleCapture(conversation);
    return {
      handled: true,
      answer: "Sale request cancelled. You can ask another question anytime.",
      saleRequest: null,
      captureStep: null,
    };
  }

  if (
    capture.status !== "idle" &&
    capture.step !== STEP_LABELS.confirmation &&
    NO_PATTERN.test(text)
  ) {
    resetSaleCapture(conversation);
    return {
      handled: true,
      answer: "Sale request cancelled. You can ask another question anytime.",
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
        ? "Great choice. How many do you need? Reply CANCEL at any time to leave ordering."
        : `${askNextQuestion(STEP_LABELS.item)} Reply CANCEL at any time to leave ordering.`,
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.item) {
    if (!isValidItem(text)) {
      return {
        handled: true,
        answer: "Please enter the product or service name, or reply CANCEL to leave ordering.",
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.requestedItem = text;
    capture.step = STEP_LABELS.quantity;
    return {
      handled: true,
      answer: askNextQuestion(capture.step),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.quantity) {
    if (!isValidQuantity(text)) {
      return {
        handled: true,
        answer: "Please enter a valid quantity, for example 1, 2, or one dozen. Reply CANCEL to leave ordering.",
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.quantity = text;
    capture.step = capture.draft.customerName ? STEP_LABELS.phone : STEP_LABELS.name;
    return {
      handled: true,
      answer: askNextQuestion(capture.step),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.name) {
    if (!isValidName(text)) {
      return {
        handled: true,
        answer: "Please enter a valid name, or reply CANCEL to leave ordering.",
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.customerName = text;
    conversation.customerName = text;
    capture.step = capture.draft.customerPhone ? STEP_LABELS.location : STEP_LABELS.phone;
    return {
      handled: true,
      answer: askNextQuestion(capture.step),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.phone) {
    if (!isValidPhone(text)) {
      return {
        handled: true,
        answer: "Please enter a valid phone number with 7 to 15 digits, or reply CANCEL to leave ordering.",
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.customerPhone = text;
    conversation.customerPhone = text;
    capture.step = STEP_LABELS.location;
    return {
      handled: true,
      answer: askNextQuestion(capture.step),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.location) {
    if (!isValidLocation(text)) {
      return {
        handled: true,
        answer: "Please enter a valid delivery address or service location, or reply CANCEL to leave ordering.",
        saleRequest: null,
        captureStep: capture.step,
      };
    }
    capture.draft.deliveryLocation = text;
    capture.step = STEP_LABELS.note;
    return {
      handled: true,
      answer: askNextQuestion(capture.step),
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  if (capture.step === STEP_LABELS.note) {
    capture.draft.note = SKIP_PATTERN.test(text) ? "" : text;
    capture.step = STEP_LABELS.confirmation;
    return {
      handled: true,
      answer: buildConfirmationText(capture.draft),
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
            "Some request details are missing. Let us restart. What product or service do you need?",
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
        answer:
          "Thank you. Your request is confirmed and sent to the business owner. They will contact you soon.",
        saleRequest,
        captureStep: null,
      };
    }

    if (NO_PATTERN.test(text)) {
      resetSaleCapture(conversation);

      return {
        handled: true,
        answer: "Request not submitted. The sale request was cancelled. You can ask another question anytime.",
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
        answer: "No problem. Let us start again. What product or service do you need?",
        saleRequest: null,
        captureStep: capture.step,
      };
    }

    return {
      handled: true,
      answer: "Please reply YES to confirm, NO to cancel, or RESTART to enter the details again.",
      saleRequest: null,
      captureStep: capture.step,
    };
  }

  return { handled: false };
}

module.exports = {
  processSaleCaptureTurn,
};
