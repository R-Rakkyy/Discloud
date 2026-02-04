const { ChannelType, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } 
                            = require('discord.js');
const embedService          = require('../services/embedService');
const { PREFIX, SEPARATOR_CHANNEL_NAME, UPLOAD_CATEGORY, DOWNLOAD_CATEGORY, RULES_CHANNEL_NAME, BASE_UPLOAD_CHANNEL, BASE_DOWNLOAD_CHANNEL, COMPONENT_IDS } 
                            = require('../utils/constants');
const { findChannel }       = require('../utils/channel_utils');

async function postInitialMessages(guild, force = false) {
    const channelsToPost = [
        { category: UPLOAD_CATEGORY,        channel: RULES_CHANNEL_NAME,    embed: embedService.getUploadRulesEmbed() },
        { category: DOWNLOAD_CATEGORY,      channel: RULES_CHANNEL_NAME,    embed: embedService.getDownloadRulesEmbed() },
        { category: UPLOAD_CATEGORY,        channel: BASE_UPLOAD_CHANNEL,   embed: embedService.getUploadChannelEmbed() },
        { category: DOWNLOAD_CATEGORY,      channel: BASE_DOWNLOAD_CHANNEL, embed: embedService.getDownloadChannelEmbed() },
    ];

    for (const { category, channel } of channelsToPost) {
        const targetChannel = findChannel(guild, category, channel);
        if (targetChannel) {
            try { 
                await sendChannelEmbed(targetChannel, force); 
            } catch (error) { 
                console.error('Failed to post/update message', error); 
            }
        }
    }

    try {
        const uploadCat         = guild.channels.cache.find(c => c.name === UPLOAD_CATEGORY && c.type === ChannelType.GuildCategory);
        const downloadCat       = guild.channels.cache.find(c => c.name === DOWNLOAD_CATEGORY && c.type === ChannelType.GuildCategory);
        const createdChannels   = [];
        if (uploadCat) createdChannels.push(...guild.channels.cache.filter(c => c.parentId === uploadCat.id && c.type === ChannelType.GuildText && c.name.startsWith(PREFIX) && c.name !== BASE_UPLOAD_CHANNEL).values());
        if (downloadCat) createdChannels.push(...guild.channels.cache.filter(c => c.parentId === downloadCat.id && c.type === ChannelType.GuildText && c.name.startsWith(PREFIX) && c.name !== BASE_DOWNLOAD_CHANNEL).values());
        for (const ch of createdChannels) {
            try { 
                await sendChannelEmbed(ch);
             } catch (e) { 
                console.error('failed to sendChannelEmbed for custom channel', ch.id, e); 
            }
        }
    } catch (err) {
        console.error('postInitialMessages: failed updating custom created channels', err);
    }
}

async function sendChannelEmbed(channel, force = false) {
    if (!channel || !channel.guild) 
        return;
    const category      = channel.parent ? channel.parent.name : '';
    const isUpload      = category.includes('Upload');
    const isDownload    = category.includes('Download');
    const embed         = isUpload ? embedService.getUploadChannelEmbed() : (isDownload ? embedService.getDownloadChannelEmbed() : null);
    if (!embed) 
        return;
    const embedJson     = embed.toJSON ? embed.toJSON() : embed;
    const categoryObj   = channel.parent ? channel.parent : null;
   
    const replaceChannelMentions = (text) => {
        if (!text) return text;
        return text.replace(/#([a-z0-9-_]+)/gi, (m, name) => {
            const lower = name.toLowerCase();
            const ch = channel.guild.channels.cache.find(c => c.parentId === (categoryObj ? categoryObj.id : null) && c.name.toLowerCase().endsWith(lower));
            return ch ? `<#${ch.id}>` : m;
        });
    };

    let desc            = replaceChannelMentions(embedJson.description || '');
    const fields        = (embedJson.fields || []).map(f => ({ name: f.name, value: replaceChannelMentions(f.value) }));
    const embedToSend   = new EmbedBuilder({ ...embedJson, description: desc, fields });
    const rows          = [];
    const row           = new ActionRowBuilder();
    
    
    if (isDownload) {
        row.addComponents(
            new ButtonBuilder().setCustomId(COMPONENT_IDS.DISPLAY_LIST).setLabel('Display List').setEmoji('📜').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(COMPONENT_IDS.LIST_FOLDERS).setLabel('Folders').setEmoji('📁').setStyle(ButtonStyle.Primary)
        );
    } else {
        row.addComponents(
            new ButtonBuilder().setCustomId(COMPONENT_IDS.CREATE_FOLDER).setLabel('Add a Folder').setEmoji('➕').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId(COMPONENT_IDS.LIST_FOLDERS).setLabel('Folders').setEmoji('📁').setStyle(ButtonStyle.Primary),
            new ButtonBuilder().setCustomId(COMPONENT_IDS.ADD_NOTE).setLabel('Add a Note').setEmoji('📝').setStyle(ButtonStyle.Success)
        );
    }
    rows.push(row);

    /* Check for existing bot message to update */
    try {
        const fetched       = await channel.messages.fetch({ limit: 20 });
        const recent        = Array.from(fetched.values()).sort((a, b) => b.createdTimestamp - a.createdTimestamp);
        let found = null;
        for (let i = 0; i < recent.length; i++) {
            const m         = recent[i];
            if (!m) continue;
            if (m.author && m.author.id === channel.client.user.id && m.embeds && m.embeds.length > 0) {
                found = { msg: m, index: i };
                break;
            }
        }

        const currentVersion            = `v${process.env.BOT_VERSION || ''}`;
        let needsUpdate                 = true;

        if (found) {
            const lastEmbed             = found.msg.embeds[0];
            const versionMatches        = lastEmbed.footer && lastEmbed.footer.text && lastEmbed.footer.text.includes(currentVersion);
            const withinRecentWindow    = found.index < 10;
            if (versionMatches && withinRecentWindow && !force) 
                    needsUpdate         = false;
            else    needsUpdate         = true;
        }

        if (!needsUpdate) return;
        if (found && found.msg) {
            try { await found.msg.delete().catch(() => {}); } catch (e) {}
        }

        await channel.send({ embeds: [embedToSend], components: rows });
    } catch (err) {
        console.error('sendChannelEmbed: failed to send/update embed to', channel.id, err);
    }
}

module.exports = { postInitialMessages, sendChannelEmbed };
