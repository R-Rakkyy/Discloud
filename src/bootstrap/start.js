const { Client, Collection, Events, GatewayIntentBits }         = require('discord.js');
const { initializeDatabase }                                    = require('../db/init');
const { logAction }                                             = require('../services/actionLogService');
const { postInitialMessages }                                   = require('../services/messageManagerService');
const { setPresence }                                           = require('./presence');
const { loadCommandsIntoClient, registerGlobalCommands }        = require('./commands');
const { registerInteractionHandlers }                           = require('./interactionHandler');
const { registerMessageHandler }                                = require('./messageHandler');

async function start() {
    /* STEP 1. INITIALIZE DATABASE */
    try {
        await initializeDatabase();
        console.log('Database initialized.');
    } catch (err) {
        console.error('Database initialization failed:', err);
        throw err;
    }

    /* STEP 2. INITIALIZE DISCORD CLIENT */
    const TOKEN             = process.env.DISCORD_TOKEN;
    const CLIENT_ID         = process.env.CLIENT_ID;
    if (!TOKEN || !CLIENT_ID) throw new Error('DISCORD_TOKEN and CLIENT_ID must be set in environment');

    const client            = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] });
    client.commands         = new Collection();

    client.once(Events.ClientReady, async c => {
        console.log(`Logged in as ${c.user.tag}`);
        try {
            await setPresence(client).catch(()=>{});
        } catch (e) { /* ignore if module fails */ }
        for (const guild of client.guilds.cache.values()) {
            await logAction(guild, 'Bot Online', 'The bot has started and is now online.').catch(()=>{});
            await postInitialMessages(guild).catch(()=>{});
        }
    });

    /* STEP 3. LOAD COMMANDS AND REGISTER HANDLERS */
    const commandsLoaded    = loadCommandsIntoClient(client);
    await registerGlobalCommands(CLIENT_ID, TOKEN, commandsLoaded);
    registerInteractionHandlers(client, postInitialMessages);
    registerMessageHandler(client);

    /* STEP 4. LOGIN */
    await client.login(TOKEN);
}

module.exports = { start };
