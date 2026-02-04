const { ChannelType, PermissionFlagsBits }                                  = require('discord.js');
const { sendChannelEmbed }                                                  = require('../services/messageManagerService');
const { logAction }                                                         = require('../services/actionLogService');
const { SEPARATOR_CHANNEL_NAME, PREFIX, UPLOAD_CATEGORY, DOWNLOAD_CATEGORY} = require('../utils/constants');

async function updateChannelPositions(guild, upCh, downCh, uploadCategory, downloadCategory) {
    try {
        const sleep             = ms => new Promise(r => setTimeout(r, ms));
        const uploadArr         = guild.channels.cache.filter(c => c.parentId === uploadCategory.id && c.type === ChannelType.GuildText).sort((a,b)=>a.position-b.position).map(c=>c);
        const uploadFiltered    = uploadArr.filter(c => c.id !== upCh.id);
        const lastSepIdx        = uploadFiltered.map(c=>c.name).lastIndexOf(SEPARATOR_CHANNEL_NAME);
        const insertIdx         = lastSepIdx >= 0 ? lastSepIdx : uploadFiltered.length;

        await upCh.setPosition(insertIdx).catch(()=>{});
        
        await sleep(100);

        const downloadArr       = guild.channels.cache.filter(c => c.parentId === downloadCategory.id && c.type === ChannelType.GuildText).sort((a,b)=>a.position-b.position).map(c=>c);
        const downloadFiltered  = downloadArr.filter(c => c.id !== downCh.id);
        const lastSepIdxD       = downloadFiltered.map(c=>c.name).lastIndexOf(SEPARATOR_CHANNEL_NAME);
        const insertIdxD        = lastSepIdxD >= 0 ? lastSepIdxD : downloadFiltered.length;
        
        await downCh.setPosition(insertIdxD).catch(()=>{});
    } catch (e) { console.error('updateChannelPositions failed', e); }
}

async function createFolder(guild, sanitized, actorTag, options = {}) {
    const uploadCategory        = guild.channels.cache.find(c => c.name === UPLOAD_CATEGORY && c.type === ChannelType.GuildCategory);
    const downloadCategory      = guild.channels.cache.find(c => c.name === DOWNLOAD_CATEGORY && c.type === ChannelType.GuildCategory);
    if (!uploadCategory || !downloadCategory) 
        throw new Error('Server not setup');

    const candidateName         = PREFIX + sanitized;
    const existingUp            = guild.channels.cache.find(c => c.name === candidateName && c.parentId === uploadCategory.id && c.type === ChannelType.GuildText);
    if (existingUp) {
        const err               = new Error('Folder already exists');
        err.code                = 'ALREADY_EXISTS';
        throw err;
    }

    const upCh                  = await guild.channels.create({ name: PREFIX + sanitized, type: ChannelType.GuildText, parent: uploadCategory });
    const botId                 = guild.client?.user?.id;
    const downPerms             = [ { id: guild.roles.everyone, deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions] } ];
    if (botId) 
        downPerms.push({ id: botId, allow: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions] });
    const downCh                = await guild.channels.create({ name: PREFIX + sanitized, type: ChannelType.GuildText, parent: downloadCategory, permissionOverwrites: downPerms });

    // background: post embeds, log and update positions
    (async () => {
        try {
            try { await sendChannelEmbed(upCh); } catch (e) { console.error('sendChannelEmbed upload failed', e); }
            try { await sendChannelEmbed(downCh); } catch (e) { console.error('sendChannelEmbed download failed', e); }
            try { await logAction(guild, 'Folder Created', `Folder ${sanitized} created by ${actorTag}`); } catch (e) { console.error('logAction failed', e); }
            try { await updateChannelPositions(guild, upCh, downCh, uploadCategory, downloadCategory); } catch (e) { console.error('updateChannelPositions failed', e); }
        } catch (e) { console.error('folderService background task failed', e); }
    })();

    return { upCh, downCh };
}

module.exports = { createFolder };
