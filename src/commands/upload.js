const { SlashCommandBuilder }                           = require('discord.js');
const db                                                = require('../db/databaseManager');
const { logAction }                                     = require('../services/actionLogService');
const embeds                                            = require('../services/embedService');
const { PREFIX, BASE_UPLOAD_CHANNEL, UPLOAD_CATEGORY, DOWNLOAD_CATEGORY, BASE_DOWNLOAD_CHANNEL } 
                                                        = require('../utils/constants');
const { handleDuplicateUpload }                         = require('../services/uploadService');
const { replaceOldFile }                                = require('../utils/upload_utils');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('upload')
        .setDescription('Uploads a file to the cloud.')
        .addAttachmentOption(option =>
            option.setName('file')
                .setDescription('The file to upload')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('folder')
                .setDescription('Specify a folder to upload to.')
                .setRequired(false)),

    /* ************************************************* */

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });

        const attachedFile      = interaction.options.getAttachment('file');
        const folderName        = interaction.options.getString('folder');
        let filePath            = '/';
        let targetChannelName   = BASE_UPLOAD_CHANNEL;

        if (folderName) {
            const sanitizedName = folderName.toLowerCase().replace(/[^a-z0-9-]/g, '');
            if (sanitizedName) {
                if (sanitizedName.length > 16) return interaction.editReply({ embeds: [embeds.getGenericErrorEmbed().setDescription('Folder name must be 16 characters or less.')] });
                filePath = `/${sanitizedName}`;
                targetChannelName = PREFIX + sanitizedName;
            }
        }

        try {
            const uploadChannel = interaction.guild.channels.cache.find(channel => channel.name === targetChannelName && channel.parent?.name === UPLOAD_CATEGORY);
            if (!uploadChannel)
                return interaction.editReply({ embeds: [embeds.getGenericErrorEmbed().setDescription(`The folder/channel \`${targetChannelName}\` was not found in the Upload category.`)] });

            const dupResult = await handleDuplicateUpload(interaction, uploadChannel, filePath, attachedFile);
            if (dupResult && dupResult.action === 'cancel') return;
            const decision = {
                attachement: attachedFile,
                action: dupResult ? dupResult.action : 'none',
                existing: dupResult ? dupResult.existing : null
            }

            const uploadMsg = await uploadChannel.send({ content: `File uploaded by <@${interaction.user.id}>`, files: [attachedFile] });

            const downloadChannelName = targetChannelName === BASE_UPLOAD_CHANNEL ? BASE_DOWNLOAD_CHANNEL : targetChannelName; // map base upload -> base download
            const downloadChannel = interaction.guild.channels.cache.find(c => c.name === downloadChannelName && c.parent?.name === DOWNLOAD_CATEGORY);
            let dbMsg = uploadMsg;
            if (downloadChannel) {
                try {
                    const mirrored = await downloadChannel.send({ content: `File uploaded by <@${interaction.user.id}>`, files: [attachedFile] });
                    if (mirrored && mirrored.attachments && mirrored.attachments.first()) dbMsg = mirrored;
                } catch (e) { console.error('Failed to mirror upload to Download channel:', e); }
            }
            const chosenAtt = dbMsg.attachments.first();
            const newFile = {
                attachmentId: chosenAtt.id,
                messageId: dbMsg.id,
                guildId: interaction.guild.id,
                name: attachedFile.name,
                url: chosenAtt.url,
                size: attachedFile.size,
                userId: interaction.user.id,
                timestamp: new Date().toISOString(),
                filePath: filePath
            };

            await db.addFile(newFile);
            if (decision.action === 'replace' && decision.existing) {
                try {
                    await replaceOldFile(decision, interaction);
                    await logAction(interaction.guild, 'File Replaced', `User <@${interaction.user.id}> replaced **${attachedFile.name}** in \`${filePath}\`.`).catch(()=>{});
                } catch (e) { console.error('Error during replace cleanup', e); }
            } else {
                await logAction(interaction.guild, 'File Uploaded', `User <@${interaction.user.id}> uploaded **${attachedFile.name}** to \`${filePath}\`.`);
            }
            const successEmbed = embeds.getSuccessEmbed('Upload Successful', `Your file **${attachedFile.name}** has been uploaded successfully to \`${filePath}\`!`);
            await interaction.editReply({ embeds: [successEmbed] });

        } catch (error) {
            console.error('Error during file upload:', error);
            const err = embeds.getGenericErrorEmbed().setDescription('An error occurred while uploading the file.');
            await interaction.editReply({ embeds: [err] });
        }
    },
};
