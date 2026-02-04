const { ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } 
                                                = require('discord.js');
const { deleteFile, getFilesByGuild }           = require('../db/databaseManager');
const { logAction }                             = require('./actionLogService');
const { makeFileDetail }                        = require('../utils/fileView');
const { PREFIX, UPLOAD_CATEGORY, BASE_UPLOAD_CHANNEL, BASE_DOWNLOAD_CHANNEL, COMPONENT_IDS, EMOJI, DOWNLOAD_CATEGORY, BACK_IDS } 
                                                = require('../utils/constants');
const { humanReadableSize }                     = require('../utils/formatters');
const { startReplyInInteraction, safeUpdate: uiSafeUpdate, paginationRow, confirmDeleteRow } 
                                                = require('./uiService');
const { startFolderList }                       = require('./folderListService');
const { findChannel }                           = require('../utils/channel_utils');

async function startFileList({ interaction, files, pageSize = 20, prefixKey = '', titlePath = '/', showFolderList = false }) {

    const userIds           = [...new Set(files.map(f => f.userId))];
    const userMap           = {};
    await Promise.all(userIds.map(async uid => {
        try { const m = await interaction.guild.members.fetch(uid); userMap[uid] = m.user.tag; }
        catch (e) { userMap[uid] = uid; }
    }));
    let currentPage         = 0;
    const totalPages        = Math.max(1, Math.ceil(files.length / pageSize));

    /* Generate embed and components for a given page */
    const generateListEmbed = (page) => {
        const start         = page * pageSize;
        const slice         = files.slice(start, start + pageSize);
        
        const e             = new EmbedBuilder()
            .setTitle(`Files in ${titlePath}`)
            .setColor(0x0099FF)

            .setDescription(slice.map((f, idx) => {
                const statusEmoji       = f.__maybeCompromised ? EMOJI.STATUS_MAYBE : EMOJI.STATUS_OK;
                const badges            = [];
                if (f.__folderMissing)
                    badges.push(`${EMOJI.MISSING_FOLDER} Missing Folder`);
                if (f.__messageMissing)
                    badges.push(`${EMOJI.MISSING_MESSAGE} Missing Message`);

                const badgeText         = badges.length ? ` — ${badges.join(' / ')}` : '';
                if (f.isNote) {
                    const preview       = (f.content || '').substring(0, 24) + ((f.content || '').length > 24 ? '...' : '');
                    return `**${start + idx + 1}.** ${statusEmoji} ${f.name} ("${preview}") - ${f.size} characters - ${userMap[f.userId] || f.userId}${badgeText}`;
                }
                const name              = (f.name || 'Unnamed File').length > 32 ? (f.name || 'Unnamed File').substring(0, 29) + '...' : (f.name || 'Unnamed File');
                return `**${start + idx + 1}.** ${statusEmoji} ${name} — ${humanReadableSize(f.size)} — ${userMap[f.userId] || f.userId}${badgeText}`;
            }).join('\n') || 'No files on this page.');
        
        e.setFooter({ text: `Page ${page + 1} / ${totalPages}` });
        return e;
    };

    /* Generate components for a given page */
    const generateComponents = (page) => {
        const start         = page * pageSize;
        const slice         = files.slice(start, start + pageSize);
        const rows          = [];
        if (slice.length > 0) {
            const menu      = new StringSelectMenuBuilder()
                .setCustomId(COMPONENT_IDS.SELECT_FILE)
                .setPlaceholder('Select a file')

                .addOptions(slice.map(f => {
                    const label             = `${f.__maybeCompromised ? EMOJI.STATUS_MAYBE + ' ' : EMOJI.STATUS_OK + ' '}${f.name}`.substring(0,100);
                    const badges            = [];
                    if (f.__folderMissing) 
                        badges.push(`${EMOJI.MISSING_FOLDER} Missing Folder`);
                    if (f.__messageMissing) 
                        badges.push(`${EMOJI.MISSING_MESSAGE} Missing Message`);

                    const meta = f.isNote ? `${f.size} chars` : `Size: ${humanReadableSize(f.size)}`;
                    const description = `${meta}${badges.length ? ` • ${badges.join(' / ')}` : ''} • ${userMap[f.userId] || f.userId}`.substring(0,100);
                    return { label, description, value: f.attachmentId };
                }));

            rows.push(new ActionRowBuilder().addComponents(menu));
        }
        const nav = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(COMPONENT_IDS.PREV_PAGE).setLabel('Previous').setStyle(ButtonStyle.Primary).setDisabled(page === 0),
            new ButtonBuilder().setCustomId(COMPONENT_IDS.NEXT_PAGE).setLabel('Next').setStyle(ButtonStyle.Primary).setDisabled(page >= totalPages - 1)
        );
        rows.push(nav);
        rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(COMPONENT_IDS.GO_TO_FOLDER_LIST).setLabel('Go to folder list').setStyle(ButtonStyle.Secondary)));
        return rows;
    };

    /* Retrieve file status (existence of messages and attachments) */
    try {
        await Promise.all(files.map(async (f) => {
            try {
                const catNames = [UPLOAD_CATEGORY, DOWNLOAD_CATEGORY];
                for (const catName of catNames) {
                    const channel       = findChannel(interaction.guild, catName, f.filePath === '/' ? ((catName === UPLOAD_CATEGORY) ? BASE_UPLOAD_CHANNEL : BASE_DOWNLOAD_CHANNEL) : PREFIX + f.filePath.substring(1));
                    if (!channel) { f.__maybeCompromised            = true;     continue; }
                    const msg           = await channel.messages.fetch(f.messageId).catch(() => null);
                    if (!msg) {     f.__maybeCompromised            = true;     continue; }
                    if (!f.isNote) {
                        if (!msg.attachments || !msg.attachments.size) 
                            {       f.__maybeCompromised            = true;     continue; }
                        const att       = msg.attachments.first();
                        if (!att || !att.id) { f.__maybeCompromised = true;     continue; }
                    } else {
                        f.content       = msg.content || '';
                    }
                                    f.__maybeCompromised            = false;    return;
                }
                                    f.__maybeCompromised            = true;     return;
            } catch (e) { f.__maybeCompromised = true; }
        }));
    } catch (e) { /* ignore */ }

    /* Send initial message */
    let message = null;
    try {
        const embed                 = generateListEmbed(currentPage);
        const comps                 = generateComponents(currentPage);
        message                     = await startReplyInInteraction(interaction, { embeds: [embed], components: comps, ephemeral: true });
    } catch (err) {
        if (err && err.code === 10062) {
            try {
                const embed             = generateListEmbed(currentPage);
                const comps             = generateComponents(currentPage);
                const fallbackMsg       = await interaction.channel.send({ embeds: [embed], components: comps }).catch(()=>null);
                if (!fallbackMsg) { 
                    await interaction.followUp?.({ content: 'Failed to show file list.', ephemeral: true }).catch(()=>{}); 
                    return; 
                } 
                message                 = fallbackMsg;
            } catch (e) {
                console.error('startFileList fallback failed', e);
                try { await interaction.followUp({ content: 'Failed to show file list.', ephemeral: true }); } catch (e) {}
                return;
            }
        }
        console.error('startFileList initial send failed', err);
        try { await interaction.followUp({ content: 'Failed to show file list.', ephemeral: true }); } catch (e) {}
        return;
    }
    if (!message) {
        try { await interaction.followUp({ content: 'Failed to show file list.', ephemeral: true }); } catch (e) {}
        return;
    }

    /* Setup collector */
    const collector = message.createMessageComponentCollector({ time: 5 * 60 * 1000 });
    const safeUpdate = async (i, payload) => {
        try { return await uiSafeUpdate(i, message, payload); } catch (e) { if (e && e.code === 10062) { console.warn('safeUpdate: interaction expired or unknown (10062), skipping reply fallback'); return; } throw e; }
    };
    const clearModals = async (i) => {
        try { await interaction.guild.modalChannels.cache.forEach(async (mc) => { try { await mc.delete().catch(() => {}); } catch (e) {} }); } catch (e) {}
        try { await message.edit({ components: [] }).catch(() => {}); } catch (e) {}
        try { await interaction.editReply({ components: [] }).catch(() => {}); } catch (e) {}
        try { await i.update({ components: [] }).catch(() => {}); } catch (e) {}
    };

    collector.on('collect', async i => {
        try {
            if (i.user.id !== interaction.user.id) 
                return i.reply({ content: 'You cannot use these interactions.', ephemeral: true });

            async function displayFile(file) {
                if (!file) 
                    return safeUpdate(i, { embeds: [new EmbedBuilder().setDescription('This file no longer exists.')], components: [] });
                
                let out;
                const catNames = [UPLOAD_CATEGORY, DOWNLOAD_CATEGORY];
                for (const catName of catNames) {
                    const channel       = findChannel(interaction.guild, catName, file.filePath === '/' ? ((catName === UPLOAD_CATEGORY) ? BASE_UPLOAD_CHANNEL : BASE_DOWNLOAD_CHANNEL) : PREFIX + file.filePath.substring(1));
                    if (!channel)       continue;

                    const searchForMsg  = await channel.messages.fetch(file.messageId).catch(() => null);
                    let messageUrl      = `https://discord.com/channels/${interaction.guild.id}/${channel.id}/${file.messageId}`;
                    const linked        = files.filter(ff => ff.messageId === file.messageId && ff.attachmentId !== file.attachmentId);
                    out                 = makeFileDetail(file, { humanReadableSize, userMap, messageUrl, prefix: prefixKey ? prefixKey + '_' : '', linkedFiles: linked, compromised: file.__maybeCompromised });
                    if (!searchForMsg)
                        continue; // message not found, try next
                    return safeUpdate(i, { embeds: [out.embed], components: out.components });
                }
                return safeUpdate(i, { embeds: [out.embed], components: out.components });
            }

            /* File selected */
            if (i.isStringSelectMenu()) {
                const attachmentId      = i.values[0];
                const file              = files.find(f => f.attachmentId === attachmentId);
                
                return await displayFile(file);
            }

            /* Go to folder list */
            if (i.isButton() && i.customId === COMPONENT_IDS.GO_TO_FOLDER_LIST) {
                try {
                    return await startFolderList(i);
                } catch (err) {
                    console.error('go_to_folder_list: failed to open folder list', err);
                    return safeUpdate(i, { content: 'Failed to open folder list.', ephemeral: true });
                }
            }

            /* Inline folder select */
            if (i.isStringSelectMenu() && i.customId === COMPONENT_IDS.SELECT_FOLDER_INLINE) {
                const path                  = i.values[0];
                try {
                    const all               = await getFilesByGuild(interaction.guild.id);
                    const filesForPath      = all.filter(f => f.filePath === path);
                    
                    if (!filesForPath || filesForPath.length === 0) 
                        return safeUpdate(i, { content: 'No files in that folder.', embeds: [], components: [] });
                    return await startFileList({ interaction: i, files: filesForPath, pageSize, prefixKey: 'local', titlePath: path, showFolderList: true });
                } catch (err) {
                    console.error('inline folder select rendering error', err);
                    return safeUpdate(i, { content: 'Failed to open that folder.', ephemeral: true });
                }
            }

            /* File detail actions */
            if (i.isStringSelectMenu() && i.customId && i.customId.startsWith(COMPONENT_IDS.SELECT_LINKED_PREFIX)) {
                const attachmentId          = i.values[0];
                const file                  = files.find(f => f.attachmentId === attachmentId);
                
                return await displayFile(file);
            }

            /* Buttons */
            if (i.isButton()) {
                const id        = i.customId;

                /* Pagination */
                if (id === COMPONENT_IDS.PREV_PAGE || id === COMPONENT_IDS.NEXT_PAGE) {
                    currentPage         += id === COMPONENT_IDS.PREV_PAGE ? -1 : 1;
                    const embed         = generateListEmbed(currentPage);
                    const comps         = generateComponents(currentPage);
                    return safeUpdate(i, { embeds: [embed], components: comps });
                }

                if (id === BACK_IDS.BACK_TO_LIST || id.startsWith(BACK_IDS.BACK_TO_FOLDER_PREFIX)) {
                    const embed         = generateListEmbed(currentPage);
                    const comps         = generateComponents(currentPage);
                    return safeUpdate(i, { embeds: [embed], components: comps });
                }

                const delMatch  = id.match(/^delete_(?:([a-zA-Z][a-zA-Z0-9]*)_)?(.+)$/);
                if (delMatch) {
                    const pref          = delMatch[1] || '';
                    const attachmentId  = delMatch[2];
                    const confirmRow    = confirmDeleteRow(`confirm_delete_${pref ? pref + '_' : ''}${attachmentId}`, `cancel_delete_${pref ? pref + '_' : ''}${attachmentId}`);
                    const confirmEmbed  = new EmbedBuilder().setTitle('Confirm Deletion').setColor(0xFF5555).setDescription('Are you sure you want to permanently delete this file? This action cannot be undone.');
                    return safeUpdate(i, { embeds: [confirmEmbed], components: [confirmRow] });
                }

                const confMatch  = id.match(/^confirm_delete_(?:([a-zA-Z][a-zA-Z0-9]*)_)?(.+)$/);
                if (confMatch) {
                    const attachmentId          = confMatch[2];
                    const file                  = files.find(f => f.attachmentId === attachmentId);
                    if (!file) 
                        return safeUpdate(i, { embeds: [new EmbedBuilder().setDescription('File not found.')], components: [] });
                    
                    try {
                        await deleteFile(attachmentId);
                        const catNames = [UPLOAD_CATEGORY, DOWNLOAD_CATEGORY];
                        for (const catName of catNames) {
                            const channel       = findChannel(interaction.guild, catName, file.filePath === '/' ? ((catName === UPLOAD_CATEGORY) ? BASE_UPLOAD_CHANNEL : BASE_DOWNLOAD_CHANNEL) : PREFIX + file.filePath.substring(1));
                            if (!channel)       continue;
    
                            const msg           = await channel.messages.fetch(file.messageId).catch(() => null);
                            if (msg) await msg.delete().catch(() => {});
                        }
                        await logAction(interaction.guild, 'File Deleted', `User <@${i.user.id}> deleted **${file.name}** from \`${file.filePath}\`.`);
                        return safeUpdate(i, { embeds: [new EmbedBuilder().setTitle('File Deleted').setDescription('The file has been deleted successfully.')], components: [] });
                    } catch (err) {
                        console.error('Error deleting file via shared handler', err);
                        return safeUpdate(i, { embeds: [new EmbedBuilder().setDescription('An error occurred while deleting the file.')], components: [] });
                    }
                }

                const cancelMatch = id.match(/^cancel_delete_(?:([a-zA-Z][a-zA-Z0-9]*)_)?(.+)$/);
                if (cancelMatch) {
                    const attachmentId = cancelMatch[2];
                    const file = files.find(f => f.attachmentId === attachmentId);
                    
                    return await displayFile(file);
                }

                const renameMatch               = id.match(new RegExp('^' + COMPONENT_IDS.RENAME_PREFIX + '(?:([a-zA-Z]+)_)?(.+)$'));
                if (renameMatch) {
                    const attachmentId          = renameMatch[2];
                    try {
                        const modal             = new ModalBuilder().setCustomId(`${COMPONENT_IDS.MODAL_RENAME_PREFIX}${attachmentId}::${message.id}::${message.channel.id}`).setTitle('Rename File');
                        const input             = new TextInputBuilder().setCustomId('new_name').setLabel('New filename').setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('new-name.mp4');

                        modal.addComponents(new ActionRowBuilder().addComponents(input));

                        clearModals(i).catch(() => {});

                        await i.showModal(modal);

                    } catch (err) {
                        console.error('rename showModal failed', err);
                        return safeUpdate(i, { content: 'Failed to open rename modal.', ephemeral: true });
                    }
                }
            }
        } catch (err) {
            console.error('fileList collector error', err);
        }
    });

    collector.on('end', async () => { try { await interaction.editReply({ components: [] }); } catch (e) { } });
}

module.exports = { startFileList };
