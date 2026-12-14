const { prisma } = require('../config/prisma');
const { generateEventId } = require('../utils/ids');

const trackEvent = async ({ eventType, userId = null, metadata = null, device = null, location = null }) => {
  try {
    await prisma.analyticsEvent.create({
      data: {
        eventId: generateEventId(),
        eventType,
        userId,
        metadata,
        device,
        location,
      },
    });
  } catch {
    // Analytics must never block core business operations
  }
};

module.exports = {
  trackEvent,
};
