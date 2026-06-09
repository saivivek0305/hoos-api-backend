const express = require('express');
const crypto = require('crypto');
const { getCurrentUser } = require('../auth');

const router = express.Router();

function newReceiptId() {
  return 'rcpt_' + crypto.randomBytes(6).toString('hex');
}

// POST /api/payment/verify
router.post('/verify', getCurrentUser, async (req, res) => {
  try {
    const { transaction_id, room_id, amount } = req.body || {};

    if (!transaction_id) {
      return res.status(400).json({ detail: 'Transaction ID is required' });
    }

    // Validate 12-digit numeric UPI Txn ID
    if (transaction_id.length !== 12 || !/^\d+$/.test(transaction_id)) {
      return res.status(400).json({ detail: 'Transaction ID must be exactly 12 numeric digits.' });
    }

    // Generate mock verification receipt
    const receipt_id = newReceiptId();
    const timestamp = new Date().toISOString();

    return res.json({
      verified: true,
      receipt_id,
      transaction_id,
      amount: amount || 0,
      timestamp
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    return res.status(500).json({ detail: error.message || 'Payment verification failed' });
  }
});

module.exports = router;
