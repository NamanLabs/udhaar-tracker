const router = require('express').Router();
const { param } = require('express-validator');
const auth = require('../middleware/auth');
const validate = require('../middleware/validate');
const { remove } = require('../controllers/transactionController');

router.delete('/:id', auth, [param('id').isMongoId().withMessage('Invalid ID')], validate, remove);

module.exports = router;