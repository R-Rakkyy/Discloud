const { SlashCommandBuilder }       = require('discord.js');
const embeds                        = require('../services/embedService');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('rules')
        .setDescription('Displays the usage rules.'),

    /* ************************************************* */

    async execute(interaction) {
        const rulesEmbed = embeds.getRulesEmbed();
        await interaction.reply({ embeds: [rulesEmbed], ephemeral: true });
    },
};
