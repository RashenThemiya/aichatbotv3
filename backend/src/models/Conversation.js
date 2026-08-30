const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    sources: {
      type: [
        {
          documentId: String,
          documentName: String,
          content: String,
          score: Number,
          pageNumber: Number,
        },
      ],
      default: [],
    },
    feedback: {
      type: String,
      enum: ["helpful", "not_helpful", ""],
      default: "",
    },
    diagnostics: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
  },
  { _id: false }
);

const saleCaptureSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["idle", "collecting"],
      default: "idle",
    },
    step: {
      type: String,
      default: null,
    },
    language: {
      type: String,
      enum: ["en", "si"],
      default: "en",
    },
    draft: {
      requestedItem: { type: String, default: "" },
      quantity: { type: String, default: "" },
      customerName: { type: String, default: "" },
      customerPhone: { type: String, default: "" },
      customerEmail: { type: String, default: "" },
      deliveryLocation: { type: String, default: "" },
      note: { type: String, default: "" },
    },
  },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    sessionId: {
      type: String,
      required: true,
      index: true,
    },
    customerName: { type: String, default: "" },
    customerEmail: { type: String, default: "" },
    customerPhone: { type: String, default: "" },
    customerExternalId: { type: String, default: "", index: true },
    customerAuthProvider: { type: String, default: "", index: true },
    channel: {
      type: String,
      enum: ["web", "sms", "voice", "whatsapp", "messenger"],
      default: "web",
    },
    messages: {
      type: [messageSchema],
      default: [],
    },
    saleCapture: {
      type: saleCaptureSchema,
      default: () => ({
        status: "idle",
        step: null,
        language: "en",
        draft: {},
      }),
    },
  },
  { timestamps: true }
);

conversationSchema.index({ companyId: 1, sessionId: 1 }, { unique: true });

module.exports = mongoose.model("Conversation", conversationSchema);
