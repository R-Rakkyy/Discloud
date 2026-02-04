const { EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder }   = require('discord.js');
const { getFilesByGuild }                                           = require('../db/databaseManager');
const embedService                                                  = require('../services/embedService');
const { PREFIX, SEPARATOR_CHANNEL_NAME, UPLOAD_CATEGORY, RULES_CHANNEL_NAME, LOG_CHANNEL_NAME, BASE_UPLOAD_CHANNEL, COMPONENT_IDS } 
                                                                    = require('../utils/constants');
const { humanReadableSize }                                         = require('../utils/formatters');
const { paginationRow, startReplyInInteraction, safeUpdate: uiSafeUpdate } = require('./uiService');

async function startFolderList(interaction) {
    try {
        /* Gather folder data */
        const uploadCategory        = interaction.guild.channels.cache.find(c => c.name === UPLOAD_CATEGORY && c.type === 4);
        if (!uploadCategory) 
            return interaction.reply?.({ content: 'Upload category not found.', ephemeral: true }).catch(()=>{});
        const children              = interaction.guild.channels.cache.filter(c => c.parentId === uploadCategory.id && c.type === 0);
        const sepPositions          = children.filter(c => c.name === SEPARATOR_CHANNEL_NAME).map(c => c.position).sort((a,b)=>a-b);
        let validChannels           = [];
        if (sepPositions.length >= 2) {
            const low               = sepPositions[0];
            const high              = sepPositions[sepPositions.length-1];
            validChannels           = children.filter(c => c.position > low && c.position < high && c.name !== RULES_CHANNEL_NAME && c.name !== LOG_CHANNEL_NAME && c.name !== BASE_UPLOAD_CHANNEL).map(c => c);
        }
        const baseChannel           = interaction.guild.channels.cache.find(c => c.name === BASE_UPLOAD_CHANNEL && c.parentId === uploadCategory.id);
        const allFiles              = await getFilesByGuild(interaction.guild.id);
        const folderMap             = {};
        for (const f of allFiles) {
            const p = f.filePath || '/';
            if (!folderMap[p])  folderMap[p] = { count: 0, size: 0 };
            folderMap[p].count      += 1;
            if (!f.isNote)      folderMap[p].size += Number(f.size) || 0;
        }

        /* Build folder list */
        const folders               = [];
        folders.push({ path: '/', display: '/', channel: baseChannel, count: folderMap['/'] ? folderMap['/'].count : 0, size: folderMap['/'] ? folderMap['/'].size : 0 });
        const seen                  = new Set();
        for (const ch of validChannels) {
            const display           = ch.name.startsWith(PREFIX) ? ch.name.slice(PREFIX.length) : ch.name;
            if (seen.has(display)) continue; // ignore duplicated
            seen.add(display);
            const path              = '/' + display;
            folders.push({ path, display, channel: ch, count: folderMap[path] ? folderMap[path].count : 0, size: folderMap[path] ? folderMap[path].size : 0 });
        }
        if (folders.length === 0) 
            return interaction.reply?.({ content: 'No folders available.', ephemeral: true }).catch(()=>{});
        const ITEMS_PER_PAGE        = 20;
        let page                    = 0;
        const totalPages            = Math.max(1, Math.ceil(folders.length / ITEMS_PER_PAGE));


        const buildPage             = (pg) => {
            const start             = pg * ITEMS_PER_PAGE;
            const slice             = folders.slice(start, start + ITEMS_PER_PAGE);
            const e                 = new EmbedBuilder()
                .setTitle('List of Folders')
                .setDescription('\n' + slice.map(f => `• ${f.channel ? `<#${f.channel.id}>` : f.display} — **${f.count}** files — **${humanReadableSize(f.size)}**`).join('\n') + '\n')
                .setFooter({ text: `Page ${pg+1} / ${totalPages}` });
            const rows              = [];
            const select            = new StringSelectMenuBuilder().setCustomId(COMPONENT_IDS.SELECT_FOLDER_FROM_LIST).setPlaceholder('Select a folder to view');
            
            for (const f of slice) select.addOptions({ label: f.display, description: `${f.count} files • ${humanReadableSize(f.size)}`, value: f.path });
            rows.push(new ActionRowBuilder().addComponents(select));
            rows.push(paginationRow(COMPONENT_IDS.PREV_FOLDERS_PAGE, COMPONENT_IDS.NEXT_FOLDERS_PAGE, pg, totalPages));
            return { embed: e, components: rows };
        };

        /* Send initial message and setup collector */
        const initial               = buildPage(page);
        try {
            const msg               = await startReplyInInteraction(interaction, { embeds: [initial.embed], components: initial.components, ephemeral: true });
            if (!msg)
                return interaction.reply?.({ embeds: [embedService.getGenericErrorEmbed().setDescription('Failed to display folders.')], ephemeral: true }).catch(()=>{});
        } catch (err) {
            if (err && err.code === 10062) 
            {
                const channelMsg    = await interaction.channel.send({ embeds: [initial.embed], components: initial.components }).catch(()=>null); 
                return channelMsg; 
            }
            console.error('startFolderList initial send failed', err);
            return interaction.reply?.({ embeds: [embedService.getGenericErrorEmbed().setDescription('Failed to display folders.')], ephemeral: true }).catch(()=>{});
        }

        const msg                   = await interaction.fetchReply().catch(()=>null);
        if (!msg)
            return;
        const collector             = msg.createMessageComponentCollector({ time: 5 * 60 * 1000 });

        const safeUpdateLocal       = async (i, payload) => {
            try { return await uiSafeUpdate(i, msg, payload); } catch (e) { }
        };

        /* Collector action (folder select, pagination) */
        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id)
                return i.reply({ content: 'You cannot use this.', ephemeral: true }).catch(()=>{});
            
            try {
                if (typeof i.isStringSelectMenu === 'function' && i.isStringSelectMenu() && i.customId === COMPONENT_IDS.SELECT_FOLDER_FROM_LIST) {
                    const path          = i.values[0];
                    const allFiles      = await getFilesByGuild(interaction.guild.id);
                    const files         = allFiles.filter(f => f.filePath === path);
                    
                    if (files.length === 0) 
                        return safeUpdateLocal(i, { content: 'No files in that folder.', embeds: [], components: [], ephemeral: true });
                    const { startFileList } = require('./fileListService');
                    return await startFileList({ interaction: i, files, pageSize: 20, prefixKey: 'local', titlePath: path, showFolderList: true });
                }

                if (typeof i.isButton === 'function' && i.isButton() && (i.customId === COMPONENT_IDS.PREV_FOLDERS_PAGE || i.customId === COMPONENT_IDS.NEXT_FOLDERS_PAGE)) {
                    page            += i.customId === COMPONENT_IDS.PREV_FOLDERS_PAGE ? -1 : 1;
                    const next      = buildPage(page);

                    return i.update({ embeds: [next.embed], components: next.components }).catch(()=>{});
                }
            } catch (err) { console.error('startFolderList collector error', err); }
        });

        return;
    } catch (err) {
        console.error('startFolderList failed', err);
        return interaction.reply?.({ embeds: [embedService.getGenericErrorEmbed().setDescription('Failed to display folders.')], ephemeral: true }).catch(()=>{});
    }
}

module.exports = { startFolderList };
