const test = require("node:test");
const assert = require("node:assert/strict");

const { processSaleCaptureTurn } = require("../src/services/saleCapture");

function conversationAt(step, draft = {}) {
  return {
    customerName: "",
    customerPhone: "",
    saleCapture: {
      status: "collecting",
      step,
      language: "en",
      draft,
    },
  };
}

test("a greeting is not accepted as an order quantity", async () => {
  const conversation = conversationAt("quantity", { requestedItem: "Cake" });

  const result = await processSaleCaptureTurn({ conversation, message: "hi" });

  assert.equal(result.handled, true);
  assert.equal(conversation.saleCapture.step, "quantity");
  assert.equal(conversation.saleCapture.draft.quantity, "");
  assert.match(result.answer, /valid quantity/i);
});

test("random letters are not accepted as a phone number", async () => {
  const conversation = conversationAt("phone", {
    requestedItem: "Cake",
    quantity: "2",
    customerName: "Sam",
  });

  const result = await processSaleCaptureTurn({ conversation, message: "dv" });

  assert.equal(result.handled, true);
  assert.equal(conversation.saleCapture.step, "phone");
  assert.equal(conversation.saleCapture.draft.customerPhone, "");
  assert.match(result.answer, /valid phone number/i);
});

test("a normal question exits ordering and continues to normal chat", async () => {
  const conversation = conversationAt("location", {
    requestedItem: "Cake",
    quantity: "2",
  });

  const result = await processSaleCaptureTurn({
    conversation,
    message: "What products are available?",
  });

  assert.equal(result.handled, false);
  assert.equal(result.exitedSaleCapture, true);
  assert.equal(conversation.saleCapture.status, "idle");
});

test("saying the user only needs information exits ordering", async () => {
  const conversation = conversationAt("note", {
    requestedItem: "Cake",
    quantity: "2",
  });

  const result = await processSaleCaptureTurn({
    conversation,
    message: "no inneed to know something",
  });

  assert.equal(result.handled, false);
  assert.equal(result.exitedSaleCapture, true);
  assert.equal(conversation.saleCapture.status, "idle");
});

test("a misspelled request to answer exits ordering", async () => {
  const conversation = conversationAt("note", {
    requestedItem: "Cake",
    quantity: "2",
  });

  const result = await processSaleCaptureTurn({
    conversation,
    message: "plaes answer me",
  });

  assert.equal(result.handled, false);
  assert.equal(result.exitedSaleCapture, true);
  assert.equal(conversation.saleCapture.status, "idle");
});

test("NO at confirmation cancels instead of restarting", async () => {
  const conversation = conversationAt("confirmation", {
    requestedItem: "Cake",
    quantity: "2",
    deliveryLocation: "Colombo",
  });

  const result = await processSaleCaptureTurn({ conversation, message: "no" });

  assert.equal(result.handled, true);
  assert.equal(conversation.saleCapture.status, "idle");
  assert.equal(conversation.saleCapture.step, null);
  assert.match(result.answer, /cancelled/i);
});

test("a misspelled negative buying phrase does not continue ordering", async () => {
  const conversation = conversationAt("item");

  const result = await processSaleCaptureTurn({
    conversation,
    message: "i no nee d to buy",
  });

  assert.equal(result.handled, false);
  assert.equal(result.exitedSaleCapture, true);
  assert.equal(conversation.saleCapture.status, "idle");
});

test("a Sinhala buying request starts a Sinhala order with the item extracted", async () => {
  const conversation = {
    customerName: "",
    customerPhone: "",
    saleCapture: { status: "idle", step: null, language: "en", draft: {} },
  };

  const result = await processSaleCaptureTurn({
    conversation,
    message: "මට කේක් එකක් ගන්න ඕන",
  });

  assert.equal(result.handled, true);
  assert.equal(conversation.saleCapture.language, "si");
  assert.equal(conversation.saleCapture.step, "quantity");
  assert.equal(conversation.saleCapture.draft.requestedItem, "කේක් එකක්");
  assert.match(result.answer, /කොපමණ/u);
});

test("Sinhala quantity is accepted and the workflow remains Sinhala", async () => {
  const conversation = conversationAt("quantity", { requestedItem: "කේක්" });
  conversation.saleCapture.language = "si";

  const result = await processSaleCaptureTurn({
    conversation,
    message: "දෙකක්",
  });

  assert.equal(result.handled, true);
  assert.equal(conversation.saleCapture.draft.quantity, "දෙකක්");
  assert.equal(conversation.saleCapture.step, "name");
  assert.match(result.answer, /නම/u);
});

test("Sinhala NO cancels an active order", async () => {
  const conversation = conversationAt("quantity", { requestedItem: "කේක්" });
  conversation.saleCapture.language = "si";

  const result = await processSaleCaptureTurn({ conversation, message: "නැහැ" });

  assert.equal(result.handled, true);
  assert.equal(conversation.saleCapture.status, "idle");
  assert.match(result.answer, /අවලංගු/u);
});

test("Sinhala no-note response skips the note instead of cancelling", async () => {
  const conversation = conversationAt("note", {
    requestedItem: "කේක්",
    quantity: "දෙකක්",
    customerName: "නදීෂා",
    customerPhone: "0771234567",
    deliveryLocation: "කොළඹ",
  });
  conversation.saleCapture.language = "si";

  const result = await processSaleCaptureTurn({ conversation, message: "නැහැ" });

  assert.equal(result.handled, true);
  assert.equal(conversation.saleCapture.step, "confirmation");
  assert.equal(conversation.saleCapture.draft.note, "");
  assert.match(result.answer, /තහවුරු/u);
});
