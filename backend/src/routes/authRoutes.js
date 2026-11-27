const router = require('express').Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');

const authRateLimit = require('../middleware/authRateLimit');
router.post('/verify-email', authRateLimit, authController.verifyEmail);
router.post('/resend-verification', authRateLimit, authController.resendVerification);
router.post('/register', authRateLimit, authController.register);
router.post('/login', authRateLimit, authController.login);
router.post('/logout', authMiddleware, authController.logout);
router.get('/me', authMiddleware, authController.getMe);
router.post('/refresh', authMiddleware, authController.refreshToken);

module.exports = router;