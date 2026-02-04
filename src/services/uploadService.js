const { ActionRowBuilder, ButtonBuilder, ButtonStyle }      = require('discord.js');
const db                                                    = require('../db/databaseManager');
const { logAction }                                         = require('./actionLogService');
const embeds                                                = require('./embedService');
const { AUTO_DELETE_CONFIRM_SECONDS }                       = require('../utils/constants');

async function handleDuplicateUpload(interaction, uploadChannel, filePath, attachedFile) {
    
    const existing          = await db.getFileByNameAndPath(interaction.guild.id, filePath, attachedFile.name);
    if (!existing) return { action: 'none' };

    const promptRow         = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('upload_replace').setLabel('Replace existing').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('upload_anyway').setLabel('Upload it anyway').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('upload_cancel').setLabel('Cancel / I will rename').setStyle(ButtonStyle.Secondary)
    );

    try {
        await interaction.editReply({ embeds: [embeds.getGenericErrorEmbed().setDescription(`A file named **${attachedFile.name}** already exists in ${filePath}. Would you like to replace it?`)], components: [promptRow] });
    } catch (e) { return { action: 'proceed' }; } // i reckon if this doesn't work, the interaction is probably dead anyway

    const replyMsg          = await interaction.fetchReply().catch(()=>null);
    if (!replyMsg) return { action: 'cancel' };

    return new Promise(resolve => {
        const collector     = replyMsg.createMessageComponentCollector({ time: 60 * 1000 });
        collector.on('collect', async i => {
            try {
                if (i.user.id !== interaction.user.id) return i.reply({ content: 'You cannot use this.', ephemeral: true }).catch(()=>{});

                /* Cancelling upload */
                if (i.customId === 'upload_cancel') {
                    await i.update({ content: `Upload cancelled. Please rename your file locally and try again.`, embeds: [], components: [] }).catch(()=>{});
                    
                    resolve({ action: 'cancel' });
                    collector.stop();
                    return;
                }

                /* Uploading anyway */
                if (i.customId === 'upload_anyway') {
                    await i.update({ content: 'Uploading file (keeping existing)...', embeds: [], components: [] }).catch(()=>{});
                    try {
                        await logAction(interaction.guild, 'File Uploaded (Duplicate kept)', `User <@${interaction.user.id}> uploaded **${attachedFile.name}** to \`${filePath}\` (duplicate kept).`).catch(()=>{});
                        const followMsg = await interaction.followUp({ embeds: [embeds.getSuccessEmbed('Uploaded', `Your file **${attachedFile.name}** has been uploaded to \`${filePath}\`. Consider renaming it to avoid confusion with the existing file.`)], ephemeral: true }).catch(()=>null);
                        if (followMsg && followMsg.delete) setTimeout(() => followMsg.delete().catch(()=>{}), AUTO_DELETE_CONFIRM_SECONDS * 1000);
                    } catch (e) {
                        console.error('Error during upload anyway', e);
                        await interaction.followUp({ embeds: [embeds.getGenericErrorEmbed().setDescription('Failed to process upload.')], ephemeral: true }).catch(()=>{});
                    }

                    resolve({ action: 'proceed' });
                    collector.stop();
                    return;
                }

                /* Replacing existing */
                if (i.customId === 'upload_replace') {
                    await i.update({ content: 'Replacing existing file...', embeds: [], components: [] }).catch(()=>{});
                    try {
                        await logAction(interaction.guild, 'File Replace Requested', `User <@${interaction.user.id}> requested replacement of **${attachedFile.name}** in \`${filePath}\`.`).catch(()=>{});
                        await interaction.followUp({ embeds: [embeds.getSuccessEmbed('Replace Requested', `Your file **${attachedFile.name}** will replace the existing file in \`${filePath}\` once uploaded.`)], ephemeral: true }).catch(()=>{});
                    } catch (e) {
                        console.error('Error during replace request handling', e);
                        await interaction.followUp({ embeds: [embeds.getGenericErrorEmbed().setDescription('Failed to process replacement request.')], ephemeral: true }).catch(()=>{});
                    }

                    resolve({ action: 'replace', existing });
                    collector.stop();
                    return;
                }

            } catch (err) { console.error('upload duplicate collector error', err); }
        });

        collector.on('end', () => { resolve({ action: 'cancel' }); });
    });
}

async function handleDuplicateForMessage(message, uploadChannel, filePath, attachment) {
    
    const existing      = await db.getFileByNameAndPath(message.guild.id, filePath, attachment.name);
    if (!existing) return { action: 'none' };

    const row           = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('upload_replace_msg').setLabel('Replace existing').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('upload_anyway_msg').setLabel('Upload it anyway').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('upload_cancel_msg').setLabel('Cancel / I will rename').setStyle(ButtonStyle.Secondary)
    );

    let replyMsg = null;
    try { replyMsg = await message.reply({ content: `A file named **${attachment.name}** already exists in ${filePath}. Replace it?`, components: [row] }); } catch (e) { return { action: 'cancel' }; }

    return new Promise(resolve => {
        const collector = replyMsg.createMessageComponentCollector({ time: 60 * 1000 });
        collector.on('collect', async i => {
            try {
                if (i.user.id !== message.author.id) return i.reply({ content: 'You cannot use this.', ephemeral: true }).catch(()=>{});
                
                /* Cancelling upload */
                if (i.customId === 'upload_cancel_msg') {
                    await i.update({ content: `Upload cancelled. Please rename your file locally and try again.`, embeds: [], components: [] }).catch(()=>{});
                    
                    resolve({ action: 'cancel' });
                    collector.stop();
                    return;
                }

                /* Uploading anyway */
                if (i.customId === 'upload_anyway_msg') {
                    await i.update({ content: 'Uploading file (keeping existing)...', embeds: [], components: [] }).catch(()=>{});
                    try {
                        await logAction(message.guild, 'File Uploaded (Duplicate kept)', `User <@${message.author.id}> uploaded **${attachment.name}** to \`${filePath}\` (duplicate kept).`).catch(()=>{});
                        const confirm = await message.reply({ embeds: [embeds.getSuccessEmbed('Uploaded', `Your file **${attachment.name}** has been uploaded to \`${filePath}\`. Consider renaming it to avoid confusion with the existing file.`)] }).catch(()=>null);
                        if (confirm && confirm.delete) setTimeout(() => confirm.delete().catch(()=>{}), AUTO_DELETE_CONFIRM_SECONDS * 1000);
                        await message.react('✅').catch(()=>{});
                    } catch (e) {
                        console.error('Error during upload anyway (message)', e);
                        await message.reply({ embeds: [embeds.getGenericErrorEmbed().setDescription('Failed to process your upload.') ] }).catch(()=>null);
                        await message.react('❌').catch(()=>{});
                    }
                    
                    resolve({ action: 'proceed' });
                    collector.stop();
                    return;
                }

                /* Replacing existing */
                if (i.customId === 'upload_replace_msg') {
                    await i.update({ content: 'Replacing existing file...', embeds: [], components: [] }).catch(()=>{});
                    try {
                        await logAction(message.guild, 'File Replace Requested', `User <@${message.author.id}> requested replacement of **${attachment.name}** in \`${filePath}\`.`).catch(()=>{});
                        await message.react('✅').catch(()=>{});
                    } catch (e) {
                        console.error('Error acknowledging replace request', e);
                        await message.react('❌').catch(()=>{});
                    }

                    resolve({ action: 'replace', existing });
                    collector.stop();
                    return;
                }
            } catch (err) { console.error('upload duplicate collector error', err); }
        });


        collector.on('end', () => { resolve({ action: 'cancel' }); });
    });
}

module.exports = { handleDuplicateUpload, handleDuplicateForMessage };

