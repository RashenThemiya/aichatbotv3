const express = require("express");

const { requireAuth } = require("../../middleware/auth");
const messengerController = require("./messenger.controller");

const router = express.Router();

router.get("/webhook", messengerController.verifyWebhook);
router.post("/webhook", messengerController.receiveWebhook);
router.post("/send", requireAuth, messengerController.sendTextMessage);

module.exports = router;
