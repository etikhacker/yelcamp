const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    subject: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    isRead: { type: Boolean, default: false },
    isReplied: { type: Boolean, default: false },
    readAt: { type: Date, default: null },
    repliedAt: { type: Date, default: null },
    ip: { type: String, trim: true, maxlength: 60, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: true } }
);

messageSchema.index({ createdAt: -1 });
messageSchema.index({ isRead: 1, createdAt: -1 });

module.exports = mongoose.model("Message", messageSchema);
