const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['credit', 'payment'], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    note: { type: String, trim: true, default: '', maxlength: 200 },
    date: { type: Date, default: Date.now },
    // Only meaningful for credit entries: the date by which it should be settled
    dueDate: { type: Date },
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Transaction', transactionSchema);