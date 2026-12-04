const express = require('express');
const router = express.Router();
const notificationsController = require('./notifications.controller');
const { authenticate, authorize } = require('../../middlewares/auth.middleware');

router.use(authenticate);

// Device tokens (FCM Push Notification - Slide 10: token01)
router.post('/device-token', notificationsController.registerDeviceToken);
router.post('/register_token', notificationsController.registerDeviceToken);
router.delete('/device-token', notificationsController.removeDeviceToken);

// Bulk read (defined before /:id routes)
router.put('/read-all', notificationsController.markAllAsRead);
router.patch('/read-all', notificationsController.markAllAsRead);

// Notifications CRUD (Slide 10: notif01, notif02, notif03)
router.get('/', notificationsController.listNotifications);
router.post('/', authorize(['ADMIN', 'BAC_SI', 'DIEU_DUONG']), notificationsController.createNotification);
router.put('/:id/read', notificationsController.markAsRead);
router.patch('/:id/read', notificationsController.markAsRead);
router.put('/:id', notificationsController.markAsRead);
router.patch('/:id', notificationsController.markAsRead);
router.delete('/:id', notificationsController.deleteNotification);

module.exports = router;
