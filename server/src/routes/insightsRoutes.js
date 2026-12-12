const router = require('express').Router();
const { query } = require('express-validator');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { risk, model, forecast } = require('../controllers/insightsController');

router.use(auth);

router.get('/risk', risk);
router.get('/model', model);
router.get(
  '/forecast',
  [query('days').optional().isInt({ min: 7, max: 90 }).withMessage('days must be between 7 and 90')],
  validate,
  forecast
);

module.exports = router;