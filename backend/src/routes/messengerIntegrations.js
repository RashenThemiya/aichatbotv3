const express = require("express");

const Company = require("../models/Company");
const MessengerIntegration = require("../models/MessengerIntegration");
const messengerService = require("../modules/messenger/messenger.service");

const router = express.Router({ mergeParams: true });

async function ensureCompany(companyId) {
  const company = await Company.findById(companyId);
  if (!company) {
    const err = new Error("Company not found");
    err.status = 404;
    throw err;
  }
  return company;
}

function secretFields(query) {
  return query.select(
    "+encryptedPageAccessToken +pageAccessTokenIv +pageAccessTokenAuthTag"
  );
}

async function findIntegration(companyId, includeSecret = false) {
  const query = MessengerIntegration.findOne({ companyId });
  return includeSecret ? secretFields(query) : query;
}

function payloadFrom(body) {
  return {
    pageId: body.pageId || body.MESSENGER_PAGE_ID,
    pageAccessToken:
      body.pageAccessToken || body.accessToken || body.MESSENGER_PAGE_ACCESS_TOKEN,
    isActive: body.isActive,
  };
}

async function ensureUniquePage(pageId, companyId) {
  const owner = await MessengerIntegration.findOne({
    pageId: String(pageId).trim(),
    companyId: { $ne: companyId },
  });
  if (owner) {
    const err = new Error("Messenger Page ID is already configured for another company");
    err.status = 409;
    throw err;
  }
}

router.post("/", async (req, res) => {
  try {
    await ensureCompany(req.params.companyId);
    const { pageId, pageAccessToken, isActive } = payloadFrom(req.body);
    if (!pageId || !String(pageId).trim()) {
      return res.status(400).json({ error: "Messenger Page ID is required" });
    }
    if (!pageAccessToken || !String(pageAccessToken).trim()) {
      return res.status(400).json({ error: "Messenger Page access token is required" });
    }
    await ensureUniquePage(pageId, req.params.companyId);

    let integration = await findIntegration(req.params.companyId, true);
    const status = integration ? 200 : 201;
    if (!integration) integration = new MessengerIntegration({ companyId: req.params.companyId });
    integration.pageId = String(pageId).trim();
    integration.isActive = typeof isActive === "boolean" ? isActive : integration.isActive;
    integration.setPageAccessToken(pageAccessToken);
    await integration.save();
    return res.status(status).json(integration.toSafeJSON());
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.get("/", async (req, res) => {
  try {
    await ensureCompany(req.params.companyId);
    const integration = await findIntegration(req.params.companyId);
    if (!integration) {
      return res.status(404).json({ error: "Messenger integration not found" });
    }
    return res.json(integration.toSafeJSON());
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

router.put("/", async (req, res) => {
  try {
    await ensureCompany(req.params.companyId);
    const integration = await findIntegration(req.params.companyId, true);
    if (!integration) {
      return res.status(404).json({ error: "Messenger integration not found" });
    }

    const { pageId, pageAccessToken, isActive } = payloadFrom(req.body);
    if (!pageId && !pageAccessToken && typeof isActive !== "boolean") {
      return res.status(400).json({ error: "Provide pageId, pageAccessToken, or isActive" });
    }
    if (pageId && String(pageId).trim() !== integration.pageId) {
      await ensureUniquePage(pageId, req.params.companyId);
      integration.pageId = String(pageId).trim();
      integration.pageName = "";
    }
    if (pageAccessToken) integration.setPageAccessToken(pageAccessToken);
    if (typeof isActive === "boolean") integration.isActive = isActive;
    await integration.save();
    return res.json(integration.toSafeJSON());
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

function sendMetaError(res, err) {
  const metaError = err.response?.data?.error;
  return res.status(err.response?.status || err.status || 500).json({
    status: "invalid",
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

router.post("/validate", async (req, res) => {
  try {
    await ensureCompany(req.params.companyId);
    return res.json(
      await messengerService.validateIntegration({ companyId: req.params.companyId })
    );
  } catch (err) {
    return sendMetaError(res, err);
  }
});

router.post("/subscribe", async (req, res) => {
  try {
    await ensureCompany(req.params.companyId);
    return res.json(
      await messengerService.subscribePage({ companyId: req.params.companyId })
    );
  } catch (err) {
    return sendMetaError(res, err);
  }
});

router.delete("/", async (req, res) => {
  try {
    await ensureCompany(req.params.companyId);
    const integration = await findIntegration(req.params.companyId);
    if (!integration) {
      return res.status(404).json({ error: "Messenger integration not found" });
    }
    await integration.deleteOne();
    return res.json({ message: "Messenger integration deleted" });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = router;
