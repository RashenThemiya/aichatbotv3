const test = require("node:test");
const assert = require("node:assert/strict");

const { mapIncomingWebhook } = require("../src/modules/messenger/messenger.mapper");
const crypto = require("node:crypto");
const config = require("../src/config");
const messengerController = require("../src/modules/messenger/messenger.controller");
const MessengerIntegration = require("../src/models/MessengerIntegration");

test("maps a Messenger Page text message", () => {
  const messages = mapIncomingWebhook({
    object: "page",
    entry: [{
      id: "page-123",
      time: 1234,
      messaging: [{
        sender: { id: "psid-456" },
        recipient: { id: "page-123" },
        timestamp: 1234,
        message: { mid: "m_1", text: "ඔබලා විකුණන්නේ මොනවාද?" },
      }],
    }],
  });

  assert.equal(messages.length, 1);
  assert.equal(messages[0].pageId, "page-123");
  assert.equal(messages[0].senderPsid, "psid-456");
  assert.equal(messages[0].messageType, "text");
  assert.equal(messages[0].textBody, "ඔබලා විකුණන්නේ මොනවාද?");
  assert.equal(messages[0].isSupported, true);
});

test("maps postback button payloads", () => {
  const [message] = mapIncomingWebhook({
    object: "page",
    entry: [{
      id: "page-123",
      messaging: [{
        sender: { id: "psid-456" },
        recipient: { id: "page-123" },
        postback: { title: "View cakes", payload: "VIEW_CAKES" },
      }],
    }],
  });

  assert.equal(message.messageType, "postback");
  assert.equal(message.textBody, "View cakes");
});

test("ignores delivery events and bot echoes", () => {
  const messages = mapIncomingWebhook({
    object: "page",
    entry: [{
      id: "page-123",
      messaging: [
        { sender: { id: "psid" }, delivery: { mids: ["m_1"] } },
        {
          sender: { id: "page-123" },
          recipient: { id: "psid" },
          message: { mid: "m_2", text: "echo", is_echo: true },
        },
      ],
    }],
  });

  assert.deepEqual(messages, []);
});

test("encrypts and decrypts a Page access token", () => {
  const previousKey = config.messengerTokenEncryptionKey;
  config.messengerTokenEncryptionKey = "messenger-test-encryption-key-at-least-32-characters";
  try {
    const integration = new MessengerIntegration({
      companyId: "507f1f77bcf86cd799439011",
      pageId: "page-123",
    });
    integration.setPageAccessToken("EAAB-secret-page-token");

    assert.notEqual(integration.encryptedPageAccessToken, "EAAB-secret-page-token");
    assert.equal(integration.getPageAccessToken(), "EAAB-secret-page-token");
    assert.equal(integration.pageAccessTokenLast4, "oken");
  } finally {
    config.messengerTokenEncryptionKey = previousKey;
  }
});

test("accepts only correctly signed Messenger webhook bodies", () => {
  const previousSecret = config.messengerAppSecret;
  config.messengerAppSecret = "test-meta-app-secret";
  try {
    const body = { object: "page", entry: [] };
    const rawBody = Buffer.from(JSON.stringify(body));
    const signature = `sha256=${crypto
      .createHmac("sha256", config.messengerAppSecret)
      .update(rawBody)
      .digest("hex")}`;
    let status;
    messengerController.receiveWebhook(
      { body, rawBody, get: () => signature },
      { sendStatus: (value) => { status = value; } }
    );
    assert.equal(status, 200);

    messengerController.receiveWebhook(
      { body, rawBody, get: () => "sha256=invalid" },
      { sendStatus: (value) => { status = value; } }
    );
    assert.equal(status, 401);
  } finally {
    config.messengerAppSecret = previousSecret;
  }
});
