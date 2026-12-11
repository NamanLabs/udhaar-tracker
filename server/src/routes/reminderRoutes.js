const router = require('express').Router();
const { query } = require('express-validator');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { list } = require('../controllers/reminderController');

router.get(
  '/',
  auth,
  [query('days').optional().isInt({ min: 0, max: 90 }).withMessage('days must be between 0 and 90')],
  validate,
  list
);

module.exports = router;