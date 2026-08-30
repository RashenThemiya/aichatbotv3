const crypto = require("crypto");

const config = require("../../config");
const { mapIncomingWebhook } = require("./messenger.mapper");
const messengerService = require("./messenger.service");

function verifyWebhook(req, res) {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (!config.messengerVerifyToken) {
    console.error("Messenger webhook verification failed: missing verify token config");
    return res.status(500).json({ error: "Messenger webhook verification is not configured" });
  }

  if (mode === "subscribe" && token === config.messengerVerifyToken) {
    console.log("Messenger webhook verified");
    return res.status(200).send(challenge);
  }

  console.warn("Messenger webhook verification failed: invalid mode or token");
  return res.sendStatus(403);
}

function hasValidSignature(req) {
  if (!config.messengerAppSecret) return false;
  const received = String(req.get("x-hub-signature-256") || "");
  if (!received.startsWith("sha256=") || !req.rawBody) return false;

  const expected = `sha256=${crypto
    .createHmac("sha256", config.messengerAppSecret)
    .update(req.rawBody)
    .digest("hex")}`;
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return (
    receivedBuffer.length === expectedBuffer.length &&
    crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
  );
}

async function processMessage(message) {
  console.log("Messenger message received", {
    messengerMessageId: message.messengerMessageId,
    messageType: message.messageType,
    senderPsid: message.senderPsid,
    pageId: message.pageId,
  });

  try {
    await messengerService.replyToIncomingMessage(message);
  } catch (err) {
    const metaError = err.response?.data?.error;
    console.error("Messenger webhook message processing failed:", {
      messengerMessageId: message.messengerMessageId,
      pageId: message.pageId,
      companyId: err.messengerContext?.companyId,
      pageAccessTokenLast4: err.messengerContext?.pageAccessTokenLast4,
      status: err.response?.status || 500,
      message: metaError?.message || err.message,
      type: metaError?.type,
      code: metaError?.code,
      errorSubcode: metaError?.error_subcode,
      fbtraceId: metaError?.fbtrace_id,
    });
  }
}

function receiveWebhook(req, res) {
  if (!config.messengerAppSecret) {
    console.error("Messenger webhook rejected: MESSENGER_APP_SECRET is not configured");
    return res.status(500).json({ error: "Messenger webhook signature validation is not configured" });
  }
  if (!hasValidSignature(req)) {
    console.warn("Messenger webhook rejected: invalid signature");
    return res.sendStatus(401);
  }

  const messages = mapIncomingWebhook(req.body);

  // Meta expects a fast acknowledgement. Process RAG replies after returning 200.
  res.sendStatus(200);
  for (const message of messages) {
    setImmediate(() => processMessage(message));
  }
}

async function sendTextMessage(req, res) {
  try {
    const { recipientId, to, text, companyId } = req.body;
    const result = await messengerService.sendTextMessage({
      recipientId: recipientId || to,
      text,
      companyId,
    });
    return res.status(200).json({ status: "sent", result });
  } catch (err) {
    const status = err.response?.status || 500;
    const metaError = err.response?.data?.error;
    return res.status(status).json({
      error: metaError?.message || err.message,
      companyId: err.messengerContext?.companyId,
      pageId: err.messengerContext?.pageId,
      pageAccessTokenLast4: err.messengerContext?.pageAccessTokenLast4,
      type: metaError?.type,
      code: metaError?.code,
      errorSubcode: metaError?.error_subcode,
      fbtraceId: metaError?.fbtrace_id,
    });
  }
}

module.exports = { receiveWebhook, sendTextMessage, verifyWebhook };
