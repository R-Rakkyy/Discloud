const { Events, ChannelType }                               = require('discord.js');
const { logAction }                                         = require('../services/actionLogService');
const { PREFIX, SEPARATOR_CHANNEL_NAME, UPLOAD_CATEGORY, RULES_CHANNEL_NAME, LOG_CHANNEL_NAME, BASE_UPLOAD_CHANNEL, BASE_DOWNLOAD_CHANNEL, DOWNLOAD_CATEGORY } 
                                                            = require('../utils/constants');
const { sanitizeFolder }                                    = require('../utils/formatters');
const { addFile }
                                                            = require('../db/databaseManager');
const { handleDuplicateForMessage }                         = require('../services/uploadService');
const { replaceOldFile, addMessageNote }                    = require('../utils/upload_utils');



/**
 * Registers message handlers for the Discord client.
 * We handle direct uploads and notes in upload channels here. 
 * (when the user posts a message with attachments or text)
 * 
 * @param {import('discord.js').Client} client 
 */        
function registerMessageHandler(client) {

    client.on(Events.MessageCreate, async message => {
        if (message.author.bot || !message.inGuild || (typeof message.inGuild === 'function' && !message.inGuild())) 
            return;
        
        const uploadCategory = message.guild.channels.cache.find(c => c.name === UPLOAD_CATEGORY && c.type === ChannelType.GuildCategory);
        if (!uploadCategory) return;
        
        if (!message.attachments || message.attachments.size === 0) return;
        if (message.channel.name === RULES_CHANNEL_NAME || message.channel.name === LOG_CHANNEL_NAME || message.channel.name === SEPARATOR_CHANNEL_NAME) 
            return;
        const uploadChildren        = message.guild.channels.cache.filter(c => c.parentId === uploadCategory.id && c.type === ChannelType.GuildText).sort((a,b)=>a.position-b.position);
        const uploadSeparators      = uploadChildren.filter(c => c.name === SEPARATOR_CHANNEL_NAME).map(c => c.position).sort((a,b)=>a-b);
        const isBaseUpload          = message.channel.name === BASE_UPLOAD_CHANNEL;
        
        let withinSeparators        = false;
        if (uploadSeparators.length >= 2) { 
                const low = uploadSeparators[0]; 
                const high = uploadSeparators[uploadSeparators.length-1];
                withinSeparators = (message.channel.position > low && message.channel.position < high); 
        }
        if (!withinSeparators && !isBaseUpload) 
            return;
        const filePath = sanitizeFolder(message.channel.name);

        /* ----------------------------- */
        /*       ATTACHMENTS HANDLER     */
        /* ----------------------------- */
        if (message.attachments && message.attachments.size > 0) {
            try {
                let addedSomething          = false;
                const attachmentsToMirror   = [];
                const decisions             = [];
                
                for (const attachment of message.attachments.values()) {
                    const res               = await handleDuplicateForMessage(message, message.channel, filePath, attachment);
                    if (!res || res.action === 'cancel') continue;
                    if (res.action === 'none' || res.action === 'proceed') {
                        attachmentsToMirror.push(attachment);
                        decisions.push({ attachment, action: 'proceed', existing: null });
                        continue;
                    }
                    if (res.action === 'replace') {
                        attachmentsToMirror.push(attachment);
                        decisions.push({ attachment, action: 'replace', existing: res.existing || null });
                        continue;
                    }
                }

                if (attachmentsToMirror.length > 0) { // upload a file case
                    const downloadChannelName           = message.channel.name === BASE_UPLOAD_CHANNEL ? BASE_DOWNLOAD_CHANNEL : message.channel.name;
                    const downloadChannel               = message.guild.channels.cache.find(c => c.name === downloadChannelName && c.parent?.name === DOWNLOAD_CATEGORY);
                    const filesPayload                  = Array.from(attachmentsToMirror).map(a => ({ attachment: a.url, name: a.name }));
                    let mirroredMsg                     = null;
                    
                    if (downloadChannel) {
                        try {
                            mirroredMsg = await downloadChannel.send({ content: `File uploaded by <@${message.author.id}>`, files: filesPayload });
                        } catch (e) {
                            mirroredMsg = null;
                            console.error('Failed to mirror attachments to Download channel:', e);
                        }
                    } else {
                        console.warn('No corresponding Download channel found for', downloadChannelName);
                    }

                    for (let idx = 0; idx < attachmentsToMirror.length; idx++) {
                        const orig              = attachmentsToMirror[idx];
                        const decision          = decisions[idx];
                        let attachmentId        = orig.id;
                        let msgId               = message.id;
                        let url                 = orig.url;
                        
                        if (mirroredMsg && mirroredMsg.attachments && mirroredMsg.attachments.size > 0) {
                            const mirAtts   = Array.from(mirroredMsg.attachments.values());
                            const mir       = mirAtts[idx] || mirAtts[0];
                            if (mir) {
                                attachmentId    = mir.id;
                                msgId           = mirroredMsg.id;
                                url             = mir.url;
                            }
                        } // else keep original attachment info. [todo] May change 
                        
                        const newFile = { attachmentId, messageId: msgId, guildId: message.guild.id, name: orig.name, url, size: orig.size, userId: message.author.id, timestamp: new Date().toISOString(), filePath };
                        await addFile(newFile);
                        addedSomething = true;

                        if (decision && decision.action === 'replace' && decision.existing) // replacd old file case
                            await replaceOldFile(decision, message);
                    }
                }

                if (addedSomething) {
                    await logAction(message.guild, 'File Uploaded', `User <@${message.author.id}> uploaded files to \`${filePath}\`.`).catch(()=>{});
                    // [todo] Consider sending an embed with file list instead of simple reaction
                    await message.react('✅').catch(()=>{});
                } else {
                    await logAction(message.guild, 'Upload Cancelled', `User <@${message.author.id}> cancelled upload to \`${filePath}\`.`).catch(()=>{});
                    // [todo] Consider sending an embed with cancellation reason instead of simple reaction
                    await message.react('❌').catch(()=>{});
                }
            } catch (error) {
                console.error('Error handling direct message upload:', error);
                // [todo] Consider sending an embed with error instead of simple reaction
                await message.react('❌').catch(()=>{});
            }
        }
        
        /* ----------------------------- */
        /*       NOTES HANDLER           */
        /* ----------------------------- */
        if (message.content && message.content.trim().length > 0) {
            try {
                await addMessageNote(message, filePath);
                await logAction(message.guild, 'Note Created', `User <@${message.author.id}> posted a note to \`${filePath}\`.`);
                // [todo] Consider sending an embed with note info instead of simple reaction
                await message.react('📝').catch(()=>{});
            } catch (err) {
                console.error('Error saving note message:', err);
                await message.react('❌').catch(()=>{});
            }
        }
    });
}

module.exports = { registerMessageHandler };
