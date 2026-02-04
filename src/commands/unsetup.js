const { SlashCommandBuilder, PermissionFlagsBits, ChannelType }     = require('discord.js');
const { clearAllFilesForGuild }                                     = require('../db/databaseManager');
const { logAction }                                                 = require('../services/actionLogService');
const embeds                                                        = require('../services/embedService');
const { UPLOAD_CATEGORY, DOWNLOAD_CATEGORY }                        = require('../utils/constants');

const CATEGORY_NAMES = [UPLOAD_CATEGORY, DOWNLOAD_CATEGORY];

module.exports = {
    data: new SlashCommandBuilder()
        .setName('unsetup')
        .setDescription('Deletes all categories, channels, and data related to the bot.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),

    /* ************************************************* */

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });

        const guild                 = interaction.guild;
        const initEmbed             = embeds.getSuccessEmbed('Unsetup Initiated', 'Deleting all channels and data...');
        await interaction.editReply({ embeds: [initEmbed] });

        try {
            await logAction(guild, 'Unsetup Initiated', `User <@${interaction.user.id}> started the unsetup process.`);
            for (const categoryName of CATEGORY_NAMES) {
                const category      = guild.channels.cache.find(c => c.name === categoryName && c.type === ChannelType.GuildCategory);
                if (category) {
                    const channels  = guild.channels.cache.filter(c => c.parentId === category.id);
                    for (const channel of channels.values()) { 
                        await channel.delete('Unsetup command executed.'); 
                    }
                    await category.delete('Unsetup command executed.');
                }
            }

            await clearAllFilesForGuild(guild.id);
        } catch (error) {
            console.error('Error during unsetup:', error);
        }
    },
};
