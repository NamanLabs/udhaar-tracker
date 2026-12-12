const router = require('express').Router();
const { body, param } = require('express-validator');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const customer = require('../controllers/customerController');
const transaction = require('../controllers/transactionController');

const idRule = param('id').isMongoId().withMessage('Invalid ID');
const phoneRule = body('phone')
  .optional({ values: 'falsy' })
  .matches(/^[0-9+\-\s]{7,15}$/)
  .withMessage('Enter a valid phone number');

const kindRule = body('kind').optional().isIn(['customer', 'supplier']).withMessage('Kind must be customer or supplier');

router.use(auth);

router.post(
  '/',
  [body('name').trim().notEmpty().withMessage('Name is required'), phoneRule, kindRule],
  validate,
  customer.create
);
router.get('/', customer.list);

router.get('/:id', [idRule], validate, customer.getOne);
router.put(
  '/:id',
  [idRule, body('name').optional().trim().notEmpty().withMessage('Name cannot be empty'), phoneRule, kindRule],
  validate,
  customer.update
);
router.delete('/:id', [idRule], validate, customer.remove);

router.post(
  '/:id/transactions',
  [
    idRule,
    body('type').isIn(['credit', 'payment']).withMessage('Type must be credit or payment'),
    body('amount').isFloat({ gt: 0 }).withMessage('Amount must be greater than 0').toFloat(),
    body('note').optional().trim().isLength({ max: 200 }).withMessage('Note is too long (max 200)'),
    body('date').optional().isISO8601().withMessage('Invalid date'),
    body('dueDate').optional({ values: 'falsy' }).isISO8601().withMessage('Invalid due date'),
    body('dueTime').optional({ values: 'falsy' }).matches(/^([01]\d|2[0-3]):[0-5]\d$/).withMessage('Time must be in HH:MM format'),
  ],
  validate,
  transaction.add
);

module.exports = router;