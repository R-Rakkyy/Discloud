const { SlashCommandBuilder }           = require('discord.js');
const embeds                            = require('../services/embedService');
const { startFolderList }               = require('../services/folderListService');


module.exports = {
    data: new SlashCommandBuilder()
        .setName('folders')
        .setDescription('Displays the folder selection modal (same as Folders button).'),

    /* ************************************************* */

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true }).catch(() => {});
        try {
            await startFolderList(interaction);
        } catch (err) {
            console.error('folders command failed', err);
            return interaction.editReply({ embeds: [embeds.getGenericErrorEmbed().setDescription('Failed to display folders.')] }).catch(() => {});
        }
    }
};
