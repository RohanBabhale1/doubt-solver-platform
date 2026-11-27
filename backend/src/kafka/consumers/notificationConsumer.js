const kafka = require('../../config/kafka');
const { processNotification } = require('../../services/notificationService');
const consumer = kafka.consumer({ groupId: 'notification-service' });
const startNotificationConsumer = async () => {
  await consumer.connect();
  await consumer.subscribe({ topics: ['doubt-events', 'reply-events', 'vote-events'], fromBeginning: false });
  await consumer.run({ eachMessage: async ({ message }) => {
    await processNotification(JSON.parse(message.value.toString()));
  } });
};
module.exports = { startNotificationConsumer };
