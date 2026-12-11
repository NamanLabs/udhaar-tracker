const { getReminders } = require('../utils/reminders');

exports.list = async (req, res, next) => {
  try {
    const days = req.query.days === undefined ? 7 : Number(req.query.days);
    const reminders = await getReminders(req.user._id, days);
    res.json({ reminders });
  } catch (err) {
    next(err);
  }
};