const { SlashCommandBuilder, EmbedBuilder }             = require('discord.js');
const db                                                = require('../db/databaseManager');
const embeds                                            = require('../services/embedService');
const { PREFIX, BASE_UPLOAD_CHANNEL, BASE_DOWNLOAD_CHANNEL, UPLOAD_CATEGORY, DOWNLOAD_CATEGORY } 
                                                        = require('../utils/constants');
const { startFileList }                                 = require('../services/fileListService');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('garbage')
        .setDescription('List files that are in non-existing folders or cannot be retrieved (possible garbage).'),

    /* ************************************************* */

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });
        try {
            const all                   = await db.getFilesByGuild(interaction.guild.id);
            const problems              = [];
            for (const f of all) {

                // Check if folder exists
                let folderMissing               = false;
                let messageMissing              = false;
                if (f.filePath && f.filePath !== '/') {
                    const channelName           = PREFIX + f.filePath.substring(1);
                    const ch                    = interaction.guild.channels.cache.find(c => c.name === channelName && c.parent?.name === UPLOAD_CATEGORY);
                    if (!ch) folderMissing      = true;
                }
                
                // Check if message exists
                try {
                    const catNames = [UPLOAD_CATEGORY, DOWNLOAD_CATEGORY];
                    for (const catName of catNames) {
                        const channelName           = f.filePath === '/' ? (catName === UPLOAD_CATEGORY ? BASE_UPLOAD_CHANNEL : BASE_DOWNLOAD_CHANNEL) : PREFIX + f.filePath.substring(1);
                        const channel               = interaction.guild.channels.cache.find(c => c.name === channelName && c.parent?.name === catName);
                        if (!channel) continue;
                        const msg                   = await channel.messages.fetch(f.messageId).catch(() => null);
                        if (msg) {
                            messageMissing          = false;
                            break;
                        } else {
                            messageMissing          = true;
                        }
                    }
                } catch (e) { messageMissing = true; }

                if (folderMissing || messageMissing) {
                    problems.push({ file: f, folderMissing, messageMissing });
                }
            }


            
            if (problems.length === 0) return interaction.editReply({ embeds: [embeds.getSuccessEmbed('Garbage Scan', 'No orphaned or missing files found.')] });

            const files = problems.map(p => { p.file.__maybeCompromised = true; p.file.__folderMissing = p.folderMissing; p.file.__messageMissing = p.messageMissing; return p.file; });
            try {
                return await startFileList({ interaction, files, pageSize: 20, prefixKey: 'garbage', titlePath: '/garbage', showFolderList: false });
            } catch (e) {
                console.error('garbage startFileList failed', e);
                return interaction.editReply({ embeds: [embeds.getGenericErrorEmbed().setDescription('Failed to open file list for garbage.')], ephemeral: true }).catch(()=>{});
            }
        } catch (err) {
            console.error('garbage command failed', err);
            await interaction.editReply({ embeds: [embeds.getGenericErrorEmbed().setDescription('Failed to run garbage scan.')] });
        }
    }
};
