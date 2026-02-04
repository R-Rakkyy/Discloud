const { SlashCommandBuilder, ChannelType }      = require('discord.js');
const embeds                                    = require('../services/embedService');
const { sanitizeFolder }                        = require('../utils/formatters');
const { PREFIX, SEPARATOR_CHANNEL_NAME, UPLOAD_CATEGORY, DOWNLOAD_CATEGORY } 
                                                = require('../utils/constants');
const { startFileList }                         = require('../services/fileListService');
const { getFilesByGuildAndPath }                = require('../db/databaseManager');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('download')
        .setDescription('Displays a list of your uploaded files.')
        .addStringOption(opt => opt.setName('folder').setDescription('Folder to view').setRequired(false)),

    /* ************************************************* */

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true }).catch(()=>{});

        let folderName                  = interaction.options?.getString?.('folder') || null;

        if (!folderName && interaction.channel && interaction.channel.parentId) {
            const parent                = interaction.guild.channels.cache.get(interaction.channel.parentId);
            if (parent && (parent.name === UPLOAD_CATEGORY || parent.name === DOWNLOAD_CATEGORY)) {
                const children          = interaction.guild.channels.cache.filter(c => c.parentId === parent.id && c.type === ChannelType.GuildText).sort((a,b)=>a.position-b.position);
                const sepPositions      = children.filter(c => c.name === SEPARATOR_CHANNEL_NAME).map(c => c.position).sort((a,b)=>a-b);
                const isBaseUpload      = interaction.channel.name === PREFIX + 'upload' || interaction.channel.name === PREFIX + 'download';
                
                let within              = false;
                if (sepPositions.length >= 2) {
                    const low           = sepPositions[0];
                    const high          = sepPositions[sepPositions.length-1];
                    within              = interaction.channel.position > low && interaction.channel.position < high;
                }
                if (within || isBaseUpload) {
                    const base          = interaction.channel.name.startsWith(PREFIX) ? interaction.channel.name.slice(PREFIX.length) : interaction.channel.name;
                    folderName          = base === 'upload' || base === 'download' ? '/' : base;
                }
            }
        }

        const filePath              = sanitizeFolder(folderName);

        try {
            const filesInPath       = getFilesByGuildAndPath(interaction.guild.id, filePath);
            if (filesInPath.length === 0) {
                const empty         = embeds.getGenericErrorEmbed().setDescription(`No files found in \`${filePath}\`.`);
                return interaction.editReply({ embeds: [empty] }).catch(() => {});
            }

           const allFolders         = await getAllFolders(interaction.guild.id);
            const showFolderList    = allFolders.rows.length > 1;
            return await startFileList({ interaction, files: filesInPath, pageSize: 20, prefixKey: '', titlePath: filePath, showFolderList });
        } catch (err) {
            console.error('Failed to display download list:', err);
            const errEmbed          = embeds.getGenericErrorEmbed().setDescription('Failed to display file list.');
            return interaction.editReply({ embeds: [errEmbed] }).catch(() => {});
        }
    }
};
