const { ActivityType } = require('discord.js');

async function setPresence(client) {
    const version           = process.env.BOT_VERSION || '0.0.0';
    const name              = process.env.BOT_NAME    || 'Discloud';

    try {
        await client.user.setPresence({
            activities: [{ name: `${name} v${version}`, type: ActivityType.Playing }],
            status: 'dnd'
        });

        console.log('Presence set:', `${name} v${version} (dnd)`);
    } catch (e) {
        console.error('Failed to set presence:', e);
    }

    try {
        if (client.application && typeof client.application.fetch === 'function')
            await client.application.fetch();
        if (client.application && typeof client.application.setDescription === 'function') {
            const desc = `${name} — v${version}`;
            await client.application.setDescription(desc);
            console.log('Application description updated.');
        }
    } catch (e) {
        console.warn('Could not update application description (may not be permitted):', e?.message || e);
    }
}

module.exports = { setPresence };
