function getMessageText(event) {
  if (event?.message?.text) return String(event.message.text);
  if (event?.postback?.title) return String(event.postback.title);
  if (event?.postback?.payload) return String(event.postback.payload);
  if (event?.message?.quick_reply?.payload) {
    return String(event.message.quick_reply.payload);
  }
  return "";
}

function getEventType(event) {
  if (event?.postback) return "postback";
  if (event?.message?.quick_reply) return "quick_reply";
  if (event?.message?.text) return "text";
  if (event?.message?.attachments?.length) return "attachment";
  return "unknown";
}

function mapIncomingWebhook(payload) {
  if (payload?.object !== "page") return [];

  const mappedMessages = [];
  const entries = Array.isArray(payload.entry) ? payload.entry : [];

  for (const entry of entries) {
    const pageId = String(entry?.id || "").trim();
    const events = Array.isArray(entry?.messaging) ? entry.messaging : [];

    for (const event of events) {
      if (event?.message?.is_echo) continue;
      if (!event?.message && !event?.postback) continue;

      const textBody = getMessageText(event).trim();
      const messageType = getEventType(event);
      const isSupported = Boolean(textBody);

      mappedMessages.push({
        pageId,
        senderPsid: String(event?.sender?.id || "").trim(),
        recipientPageId: String(event?.recipient?.id || pageId).trim(),
        messengerMessageId: String(event?.message?.mid || event?.postback?.mid || ""),
        messageType,
        textBody,
        isSupported,
        fallbackText: isSupported
          ? ""
          : "Unsupported Messenger message type. Please send a text message.",
        rawTimestamp: event?.timestamp || entry?.time || "",
      });
    }
  }

  return mappedMessages.filter((message) => message.pageId && message.senderPsid);
}

module.exports = { mapIncomingWebhook };
