const { EmbedBuilder, ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle }   = require('discord.js');
const { UPLOAD_CATEGORY, DOWNLOAD_CATEGORY, LOG_CHANNEL_NAME, COMPONENT_IDS }       = require('./constants');
const { findChannel }                                                               = require('./channel_utils');

async function logAction(guild, title, description) {
    if (!guild) return;

    const logEmbed              = new EmbedBuilder()
        .setTitle(title)
        .setDescription(description)
        .setColor(0xFFA500)
        .setTimestamp();

    try {
        const uploadLogChannel      = findChannel(guild, UPLOAD_CATEGORY, LOG_CHANNEL_NAME);
        const downloadLogChannel    = findChannel(guild, DOWNLOAD_CATEGORY, LOG_CHANNEL_NAME);
        const targets = [];

        if (uploadLogChannel)   targets.push(uploadLogChannel);
        if (downloadLogChannel) targets.push(downloadLogChannel);

        if (targets.length === 0 && guild.systemChannel && guild.systemChannel.type === ChannelType.GuildText) {
            targets.push(guild.systemChannel);
        }

        if (targets.length === 0) { return; }


        const okRow = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(COMPONENT_IDS.OK).setLabel(' OK ').setEmoji('✅').setStyle(ButtonStyle.Secondary)
        );

        for (const ch of targets) {
            try {
                await ch.send({ embeds: [logEmbed], components: [okRow] });
            } catch (err) {
                console.error('Failed sending log to channel', ch.id, err);
            }
        }
    } catch (error) {
        console.error('Failed to send log message:', error);
    }
}

module.exports = { logAction };
