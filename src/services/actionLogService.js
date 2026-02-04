const logger = require('../utils/logger');

async function logAction(guild, title, description) {
    try {
        return await logger.logAction(guild, title, description);
    } catch (e) {
        console.error('actionLogService.logAction failed', e);
    }
}

module.exports = { logAction };
