const crypto = require("crypto");
const mongoose = require("mongoose");

const config = require("../config");

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const KEY_LENGTH = 32;

function getEncryptionKey() {
  if (!config.messengerTokenEncryptionKey) {
    throw new Error("Missing Messenger token encryption key");
  }

  return crypto.scryptSync(
    config.messengerTokenEncryptionKey,
    "messenger-page-access-token",
    KEY_LENGTH
  );
}

function encryptToken(token) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(String(token), "utf8"),
    cipher.final(),
  ]);

  return {
    encryptedPageAccessToken: encrypted.toString("base64"),
    pageAccessTokenIv: iv.toString("base64"),
    pageAccessTokenAuthTag: cipher.getAuthTag().toString("base64"),
    pageAccessTokenLast4: String(token).slice(-4),
  };
}

function decryptToken({
  encryptedPageAccessToken,
  pageAccessTokenIv,
  pageAccessTokenAuthTag,
}) {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getEncryptionKey(),
    Buffer.from(pageAccessTokenIv, "base64")
  );
  decipher.setAuthTag(Buffer.from(pageAccessTokenAuthTag, "base64"));

  return Buffer.concat([
    decipher.update(Buffer.from(encryptedPageAccessToken, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

const messengerIntegrationSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      unique: true,
      index: true,
    },
    pageId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    pageName: { type: String, default: "", trim: true },
    encryptedPageAccessToken: { type: String, required: true, select: false },
    pageAccessTokenIv: { type: String, required: true, select: false },
    pageAccessTokenAuthTag: { type: String, required: true, select: false },
    pageAccessTokenLast4: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

messengerIntegrationSchema.methods.setPageAccessToken = function setPageAccessToken(token) {
  if (!token || !String(token).trim()) {
    throw new Error("Messenger Page access token is required");
  }
  Object.assign(this, encryptToken(String(token).trim()));
};

messengerIntegrationSchema.methods.getPageAccessToken = function getPageAccessToken() {
  return decryptToken(this);
};

messengerIntegrationSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    _id: this._id,
    companyId: this.companyId,
    pageId: this.pageId,
    pageName: this.pageName,
    pageAccessTokenLast4: this.pageAccessTokenLast4,
    hasPageAccessToken: Boolean(
      this.encryptedPageAccessToken || this.pageAccessTokenLast4
    ),
    isActive: this.isActive,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

module.exports = mongoose.model("MessengerIntegration", messengerIntegrationSchema);
