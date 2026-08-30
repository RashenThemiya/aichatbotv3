const axios = require("axios");

const config = require("../../config");
const Company = require("../../models/Company");
const Conversation = require("../../models/Conversation");
const MessengerIntegration = require("../../models/MessengerIntegration");
const ragClient = require("../../services/ragClient");
const { preprocessUserMessage } = require("../../services/messagePreprocessor");
const { processSaleCaptureTurn } = require("../../services/saleCapture");

function graphVersion() {
  const value = String(config.graphApiVersion || "").trim();
  if (!value) throw new Error("Missing Messenger configuration: GRAPH_API_VERSION");
  return value.startsWith("v") ? value : `v${value}`;
}

function graphUrl(path) {
  return `https://graph.facebook.com/${graphVersion()}/${path}`;
}

function mapSources(sources) {
  return (sources || []).map((source) => ({
    documentId: source.document_id,
    documentName: source.document_name,
    content: source.content,
    score: source.score,
    pageNumber: source.page_number,
  }));
}

async function getCompany(companyId) {
  const company = await Company.findById(companyId);
  if (!company) throw new Error("Messenger company not found");
  if (!company.isActive) throw new Error("Messenger company is inactive");
  return company;
}

function secretFields(query) {
  return query.select(
    "+encryptedPageAccessToken +pageAccessTokenIv +pageAccessTokenAuthTag"
  );
}

async function getIntegrationByPageId(pageId) {
  if (!pageId || !String(pageId).trim()) {
    throw new Error("Messenger Page ID missing from webhook payload");
  }

  const integration = await secretFields(
    MessengerIntegration.findOne({ pageId: String(pageId).trim(), isActive: true })
  );
  if (!integration) {
    throw new Error("Active Messenger integration not found for Page ID");
  }
  await getCompany(integration.companyId);
  return integration;
}

async function getIntegrationByCompanyId(companyId) {
  if (!companyId || !String(companyId).trim()) {
    throw new Error("Company ID is required for Messenger send");
  }

  const integration = await secretFields(
    MessengerIntegration.findOne({ companyId, isActive: true })
  );
  if (!integration) {
    throw new Error("Active Messenger integration not found for company");
  }
  await getCompany(integration.companyId);
  return integration;
}

async function createRagReply(incomingMessage) {
  if (!incomingMessage.isSupported) {
    return {
      answer: incomingMessage.fallbackText,
      sources: [],
      conversationId: null,
      sessionId: null,
    };
  }

  const question = String(incomingMessage.textBody || "").trim();
  if (!question) {
    return {
      answer: "Please send a text message so I can help you.",
      sources: [],
      conversationId: null,
      sessionId: null,
    };
  }

  const integration = await getIntegrationByPageId(incomingMessage.pageId);
  const company = await getCompany(integration.companyId);
  const sessionId = `messenger:${incomingMessage.senderPsid}`;

  let conversation = await Conversation.findOne({ companyId: company._id, sessionId });
  if (!conversation) {
    conversation = new Conversation({
      companyId: company._id,
      sessionId,
      customerExternalId: incomingMessage.senderPsid,
      customerAuthProvider: "facebook_messenger",
      channel: "messenger",
      messages: [],
    });
  }

  conversation.messages.push({ role: "user", content: question });

  const saleCaptureResult = await processSaleCaptureTurn({
    conversation,
    message: question,
    companyId: company._id,
    channel: "messenger",
    customer: {
      name: conversation.customerName,
      phone: conversation.customerPhone,
      email: conversation.customerEmail,
    },
  });

  if (saleCaptureResult.handled) {
    conversation.messages.push({ role: "assistant", content: saleCaptureResult.answer });
    await conversation.save();
    return {
      answer: saleCaptureResult.answer,
      sources: [],
      conversationId: conversation._id,
      sessionId,
      integration,
      saleRequest: saleCaptureResult.saleRequest || null,
    };
  }

  const preprocessed = await preprocessUserMessage(question);
  if (preprocessed.type === "small_talk") {
    conversation.messages.push({ role: "assistant", content: preprocessed.reply });
    await conversation.save();
    return {
      answer: preprocessed.reply,
      sources: [],
      conversationId: conversation._id,
      sessionId,
      integration,
    };
  }

  const ragResult = await ragClient.queryKnowledge({
    companyId: company._id.toString(),
    question: preprocessed.question,
    history: conversation.messages
      .slice(0, -1)
      .slice(-6)
      .map((item) => `${item.role}: ${item.content}`),
  });
  const sources = mapSources(ragResult.sources);
  const answer = ragResult.answer || "I could not find an answer for that yet.";

  conversation.messages.push({ role: "assistant", content: answer, sources });
  await conversation.save();

  return {
    answer,
    sources,
    conversationId: conversation._id,
    sessionId,
    integration,
  };
}

async function sendTextMessage({ recipientId, text, companyId, integration }) {
  if (!recipientId || !String(recipientId).trim()) {
    throw new Error("Messenger recipient PSID is required");
  }
  if (!text || !String(text).trim()) {
    throw new Error("Messenger message text is required");
  }

  const activeIntegration = integration || (await getIntegrationByCompanyId(companyId));
  const pageAccessToken = activeIntegration.getPageAccessToken();

  try {
    const response = await axios.post(
      graphUrl("me/messages"),
      {
        recipient: { id: String(recipientId).trim() },
        messaging_type: "RESPONSE",
        message: { text: String(text).trim() },
      },
      {
        headers: {
          Authorization: `Bearer ${pageAccessToken}`,
          "Content-Type": "application/json",
        },
      }
    );
    return response.data;
  } catch (err) {
    err.messengerContext = {
      companyId: activeIntegration.companyId?.toString(),
      pageId: activeIntegration.pageId,
      pageAccessTokenLast4: activeIntegration.pageAccessTokenLast4,
    };
    throw err;
  }
}

async function validateIntegration({ companyId }) {
  const integration = await getIntegrationByCompanyId(companyId);
  const pageAccessToken = integration.getPageAccessToken();

  try {
    const response = await axios.get(graphUrl(integration.pageId), {
      params: { fields: "id,name" },
      headers: { Authorization: `Bearer ${pageAccessToken}` },
    });
    integration.pageName = response.data?.name || integration.pageName || "";
    await integration.save();
    return {
      status: "valid",
      companyId: integration.companyId,
      pageId: integration.pageId,
      pageAccessTokenLast4: integration.pageAccessTokenLast4,
      metaPage: response.data,
    };
  } catch (err) {
    err.messengerContext = {
      companyId: integration.companyId?.toString(),
      pageId: integration.pageId,
      pageAccessTokenLast4: integration.pageAccessTokenLast4,
    };
    throw err;
  }
}

async function subscribePage({ companyId }) {
  const integration = await getIntegrationByCompanyId(companyId);
  const pageAccessToken = integration.getPageAccessToken();
  try {
    const response = await axios.post(
      graphUrl(`${integration.pageId}/subscribed_apps`),
      null,
      {
        params: { subscribed_fields: "messages,messaging_postbacks" },
        headers: { Authorization: `Bearer ${pageAccessToken}` },
      }
    );
    return { status: "subscribed", pageId: integration.pageId, result: response.data };
  } catch (err) {
    err.messengerContext = {
      companyId: integration.companyId?.toString(),
      pageId: integration.pageId,
      pageAccessTokenLast4: integration.pageAccessTokenLast4,
    };
    throw err;
  }
}

async function replyToIncomingMessage(incomingMessage) {
  const reply = await createRagReply(incomingMessage);
  const integration = reply.integration || (await getIntegrationByPageId(incomingMessage.pageId));
  const metaResult = await sendTextMessage({
    recipientId: incomingMessage.senderPsid,
    text: reply.answer,
    integration,
  });
  return { ...reply, integration: undefined, metaResult };
}

module.exports = {
  createRagReply,
  replyToIncomingMessage,
  sendTextMessage,
  subscribePage,
  validateIntegration,
};
