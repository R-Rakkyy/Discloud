const fs                    = require('node:fs');
const path                  = require('node:path');
const { REST, Routes }      = require('discord.js');

/**
 * Loads command files into the Discord client and returns an array of command data for registration.
 * 
 * @param {import('discord.js').Client} client 
 * @returns {Array} commands
 */
function loadCommandsIntoClient(client) {
    client.commands     = client.commands || new Map();
    const commands      = [];
    const commandsPath  = path.join(__dirname, '..', 'commands');

    if (!fs.existsSync(commandsPath)) return commands;
    const commandFiles = fs.readdirSync(commandsPath).filter(f => f.endsWith('.js'));

    for (const file of commandFiles) {
        try {
            const cmd = require(path.join(commandsPath, file));
            if (cmd && cmd.data && cmd.execute) {
                client.commands.set(cmd.data.name || (cmd.data.toJSON && cmd.data.toJSON().name), cmd);
                if (cmd.data && typeof cmd.data.toJSON === 'function') commands.push(cmd.data.toJSON());
            }
        } catch (e) {
            console.error('Failed loading command', file, e);
        }
    }
    return commands;
}

/**
 * Registers global application commands with Discord.
 * 
 * @param {string} clientId 
 * @param {string} token 
 * @param {Array} commands 
 */
async function registerGlobalCommands(clientId, token, commands) {
    if (!clientId || !token) return;

    try {
        const rest = new REST({ version: '10' }).setToken(token);
        await rest.put(Routes.applicationCommands(clientId), { body: commands });
        console.log('Registered application commands');
    } catch (e) {
        console.error('Failed to register commands', e);
    }
}

module.exports = { loadCommandsIntoClient, registerGlobalCommands };
