const { SlashCommandBuilder, ChannelType, PermissionFlagsBits } = require('discord.js');
const { logAction } = require('../services/actionLogService');
const { postInitialMessages } = require('../services/messageManagerService');
const embeds = require('../services/embedService');
const { SEPARATOR_CHANNEL_NAME, UPLOAD_CATEGORY, DOWNLOAD_CATEGORY, RULES_CHANNEL_NAME, LOG_CHANNEL_NAME, BASE_UPLOAD_CHANNEL, BASE_DOWNLOAD_CHANNEL } = require('../utils/constants');
const { createAndLockChannel } = require('../utils/channel_utils');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('setup')
        .setDescription('Creates the required categories and channels for the cloud storage.')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    
    /* ************************************************* */

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        const guild                     = interaction.guild;

        try {
            const uploadCategory        = await guild.channels.create({ name: UPLOAD_CATEGORY, type: ChannelType.GuildCategory });
            await createAndLockChannel(guild, RULES_CHANNEL_NAME, uploadCategory);
            await createAndLockChannel(guild, SEPARATOR_CHANNEL_NAME, uploadCategory);
            await guild.channels.create({ name: BASE_UPLOAD_CHANNEL, type: ChannelType.GuildText, parent: uploadCategory });
            await createAndLockChannel(guild, SEPARATOR_CHANNEL_NAME, uploadCategory);
            await guild.channels.create({ name: LOG_CHANNEL_NAME, type: ChannelType.GuildText, parent: uploadCategory });

            const downloadCategory      = await guild.channels.create({ name: DOWNLOAD_CATEGORY, type: ChannelType.GuildCategory });
            await createAndLockChannel(guild, RULES_CHANNEL_NAME, downloadCategory);
            await createAndLockChannel(guild, SEPARATOR_CHANNEL_NAME, downloadCategory);
            await createAndLockChannel(guild, BASE_DOWNLOAD_CHANNEL, downloadCategory);
            await createAndLockChannel(guild, SEPARATOR_CHANNEL_NAME, downloadCategory);
            await guild.channels.create({ name: LOG_CHANNEL_NAME, type: ChannelType.GuildText, parent: downloadCategory });

            await postInitialMessages(guild, true);
            
            await logAction(guild, 'Setup Complete', `User <@${interaction.user.id}> completed the setup.`);
            const successEmbed          = embeds.getSuccessEmbed('Setup Complete', 'Categories and channels have been created successfully!');
            await interaction.editReply({ embeds: [successEmbed] });
        } catch (error) {
            console.error('Error creating channels during setup:', error);
            const err = embeds.getGenericErrorEmbed().setDescription('An error occurred while creating the channels and categories.');
            await interaction.editReply({ embeds: [err] });
        }
    },
};
