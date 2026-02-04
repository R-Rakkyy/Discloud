const { PREFIX, SEPARATOR_CHANNEL_NAME, UPLOAD_CATEGORY, DOWNLOAD_CATEGORY, BASE_UPLOAD_CHANNEL, BASE_DOWNLOAD_CHANNEL, COMPONENT_IDS } 
                                                            = require('../utils/constants');
const { Events, ChannelType, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } 
                                                            = require('discord.js');
const embedService                                          = require('../services/embedService');
const { getFilesByGuildAndPath, updateFileName, getFileByAttachmentId, deleteFile, getAllFolders } 
                                                            = require('../db/databaseManager');
const { sanitizeFolder }                                    = require('../utils/formatters');
const { startFileList }                                     = require('../services/fileListService');
const { startFolderList }                                   = require('../services/folderListService');
const { folderService }                                     = require('../services/folderService');
const { logAction }                                         = require('../services/actionLogService');
const { confirmService }                                    = require('../services/confirmService');
const { replaceOldFile, addMessageNote } = require('../utils/upload_utils');

/**
 * Registers interaction handlers for the Discord client.
 * 
 * @param {import('discord.js').Client} client 
 * @param {Function} postInitialMessages 
 */
function registerInteractionHandlers(client, postInitialMessages) {
    client.on(Events.InteractionCreate, async interaction => {

        try { if (!interaction.inGuild || (typeof interaction.inGuild === 'function' && !interaction.inGuild())) return; } catch (e) {}
        
        /* ----------------------------- */
        /*       DISPLAY LIST HANDLER    */
        /* ----------------------------- */

        if (typeof interaction.isButton === 'function' && interaction.isButton() && interaction.customId === COMPONENT_IDS.DISPLAY_LIST) {
            try {
                let folderName                      = null;
                if (interaction.channel && interaction.channel.parentId) {
                    const parent                    = interaction.guild.channels.cache.get(interaction.channel.parentId);
                    if (parent && (parent.name === UPLOAD_CATEGORY || parent.name === DOWNLOAD_CATEGORY)) {
                        const children              = interaction.guild.channels.cache.filter(c => c.parentId === parent.id && c.type === ChannelType.GuildText).sort((a,b)=>a.position-b.position);
                        const sepPositions          = children.filter(c => c.name === SEPARATOR_CHANNEL_NAME).map(c => c.position).sort((a,b)=>a-b);
                        const isBaseUpload          = interaction.channel.name === PREFIX + 'upload' || interaction.channel.name === PREFIX + 'download';
                        let within                  = false;
                        if (sepPositions.length >= 2) {
                            const low               = sepPositions[0];
                            const high              = sepPositions[sepPositions.length-1];
                            within                  = interaction.channel.position > low && interaction.channel.position < high;
                        }
                        if (within || isBaseUpload) {
                            const base              = interaction.channel.name.startsWith(PREFIX) ? interaction.channel.name.slice(PREFIX.length) : interaction.channel.name;
                            folderName              = base === 'upload' || base === 'download' ? '/' : base;
                        }
                    }
                }

                const filePath              = sanitizeFolder(folderName);
                const filesInPath           = await getFilesByGuildAndPath(interaction.guild.id, filePath);
                if (filesInPath.length === 0)
                    return interaction.reply({ embeds: [embedService.getGenericErrorEmbed().setDescription(`No files found in \`${filePath}\`.`)], ephemeral: true }).catch(()=>{});

                const allFolders            = await getAllFolders(interaction.guild.id);
                const showFolderList        = allFolders.rows.length > 1;
                return await startFileList({ interaction, files: filesInPath, pageSize: 20, prefixKey: '', titlePath: filePath, showFolderList });
            } catch (e) {
                console.error('display_list handler failed', e);
                return interaction.reply({ embeds: [embedService.getGenericErrorEmbed()], ephemeral: true }).catch(()=>{});
            }
        }

        /* ----------------------------- */
        /*       OTHER BUTTON HANDLER    */
        /* ----------------------------- */

        // button routing
        if (typeof interaction.isButton         === 'function' && interaction.isButton()) 
            return handleButton(interaction, client);
        // modal create a folder
        if (typeof interaction.isModalSubmit    === 'function' && interaction.isModalSubmit() && interaction.customId === COMPONENT_IDS.MODAL_CREATE_FOLDER) 
            return handleCreateFolderModal(interaction, postInitialMessages);
        //  modal add a note
        if (typeof interaction.isModalSubmit    === 'function' && interaction.isModalSubmit() && interaction.customId === COMPONENT_IDS.MODAL_ADD_NOTE) 
            return handleAddNoteModal(interaction);
        // modal rename
        if (typeof interaction.isModalSubmit    === 'function' && interaction.isModalSubmit() && interaction.customId && interaction.customId.startsWith(COMPONENT_IDS.MODAL_RENAME_PREFIX)) 
            return handleRenameModal(interaction);

        if (interaction.isCommand && interaction.commandName) {
            const command = client.commands.get(interaction.commandName);
            if (!command) return;
            try { await command.execute(interaction, { client }); } catch (err) { console.error('Command execution error', err); try { await interaction.reply({ embeds: [embedService.getGenericErrorEmbed()], ephemeral: true }); } catch (e) {} }
        }
    });
}

/**
 * Handles the create folder modal submission.
 * 
 * @param {import('discord.js').ModalSubmitInteraction} interaction 
 * @param {Function} postInitialMessages 
 */
async function handleCreateFolderModal(interaction, postInitialMessages) {
    try {
        await interaction.deferReply({ ephemeral: true }).catch(()=>{});

        const folderRaw             = interaction.fields.getTextInputValue('folder_name');
        const sanitized             = folderRaw.toLowerCase().replace(/[^a-z0-9-]/g, '');
        if (!sanitized)                 return interaction.editReply({ content: 'Invalid folder name.', ephemeral: true }).catch(()=>{});
        if (sanitized.length > 16)      return interaction.editReply({ content: 'Folder name must be 16 characters or less.', ephemeral: true }).catch(()=>{});
        
        try {
            await folderService.createFolder(interaction.guild, sanitized, `<@${interaction.user.id}>`);
            try { await interaction.editReply({ content: 'Folder `' + sanitized + '` created successfully.' }).catch(()=>{}); } catch (e) { await interaction.reply({ content: 'Folder created.', ephemeral: true }).catch(()=>{}); }
        } catch (err) {
            if (err && err.code === 'ALREADY_EXISTS') 
                return interaction.editReply({ content: `Folder \`${sanitized}\` already exists.`, ephemeral: true }).catch(()=>{});
            throw err;
        }

        return;
    } catch (err) { console.error('Error handling create folder modal submit:', err); return interaction.editReply({ content: 'An error occurred while creating the folder.', ephemeral: true }).catch(()=>{}); }
}

/**
 * Handles the add note modal submission.
 * @param {import('discord.js').ModalSubmitInteraction} interaction
 * */
async function handleAddNoteModal(interaction) {
    try {
        const noteNameRaw       = interaction.fields.getTextInputValue('note_name') || '';
        const content           = interaction.fields.getTextInputValue('note_content') || '';
        if (!content || content.trim().length === 0)
            return interaction.reply({ content: 'Note content cannot be empty.', ephemeral: true }).catch(()=>{});
        if (content.length > 2000) // [todo] split into multiple notes?
            return interaction.reply({ content: 'Note content cannot be longer than 2000 characters.', ephemeral: true }).catch(()=>{});

        const channel           = interaction.channel; 
        let   filePath          = '/';

        if (channel && channel.parent && channel.parent.name && channel.parent.name.includes('Upload')) { 
            const base      = channel.name.startsWith(PREFIX) ? channel.name.slice(PREFIX.length) : channel.name; 
            filePath            = sanitizeFolder(base); 
        }

        const sent              = await interaction.channel.send({ content });
        await addMessageNote(sent, filePath, noteNameRaw.trim() ? noteNameRaw.trim() : null);

        await interaction.reply({ content: 'Note added successfully.', ephemeral: true }).catch(()=>{});
        return;
    } catch (err) { console.error('add note modal submit error', err); return interaction.reply({ content: 'Failed to add note.', ephemeral: true }).catch(()=>{}); }
}

/**
 * Handles the rename modal submission.
 * 
 * @param {import('discord.js').ModalSubmitInteraction} interaction 
 */
async function handleRenameModal(interaction) {
    try {
        await interaction.deferReply({ ephemeral: true }).catch(()=>{});
        const remainder         = interaction.customId.split(COMPONENT_IDS.MODAL_RENAME_PREFIX)[1];
        let attachmentId        = remainder;
        if (remainder && remainder.includes('::')) {
            const parts     = remainder.split('::'); // attachmentId::originMessageId::originChannelId (channel optional)
            attachmentId        = parts[0];
        }
        const newName           = interaction.fields.getTextInputValue('new_name');
        if (!newName || newName.length > 64) 
            return interaction.reply({ content: 'New name must be 1-64 characters long.', ephemeral: true }).catch(()=>{});

        await updateFileName(attachmentId, newName);

        try { await logAction.logAction(interaction.guild, 'File Renamed', `User <@${interaction.user.id}> renamed file to **${newName}**`); } catch (e) {}
        try { await confirmService.sendConfirmation(interaction, `Renamed to ${newName}`, { ephemeral: true }); } catch (e) {}

        /* B.E: Notify original message if possible */
        try {
            const dbFile            = await getFileByAttachmentId(attachmentId);
            if (dbFile && dbFile.messageId) {
                let foundMsg        = null;
                for (const ch of interaction.guild.channels.cache.values()) {
                    if (!ch || ch.type !== ChannelType.GuildText) continue;
                    try {
                        const m     = await ch.messages.fetch(dbFile.messageId).catch(()=>null);
                        if (m) { foundMsg = m; break; }
                    } catch (e) { }
                }
                if (foundMsg) { try { await foundMsg.reply({ content: `I updated the stored name for this upload to: **${newName}**` }).catch(()=>{}); } catch (e) {} }
            }
        } catch (err) { console.error('rename confirm reply failed', err); }

        /*  
            I used to try to edit the original (menu) message, but that never worked
            because it is ephemeral. So now we just send a simple confirmation reply above.
        */

        try { await interaction.editReply({ content: 'File renamed successfully.' }).catch(()=>{}); } catch (e) {}
        
        return;
    } catch (err) {
        console.error('rename modal submit error', err);
        try { await interaction.editReply({ content: 'Failed to rename file.' }).catch(()=>{}); } catch (e) { try { await interaction.reply({ content: 'Failed to rename file.', ephemeral: true }).catch(()=>{}); } catch (ee) {} }
    }
}

function handleButton(interaction, client) {
    const id                        = interaction.customId;
    if (!id)                        return;

    if (id.startsWith(COMPONENT_IDS.GARBAGE_DELETE_PREFIX)) {
        handleGarbageDeletion(id, interaction);
        return;
    }
    if (id.startsWith(COMPONENT_IDS.GARBAGE_DELETE_MSG_PREFIX)) {
        handleGarbageMessageDeletion(id, interaction);
        return;
    }

    switch (id) {
        case COMPONENT_IDS.LIST_FOLDERS:
            try { return startFolderList(interaction); } catch (e) { console.error('list_folders handler failed', e); return interaction.reply({ content: 'Failed to list folders.', ephemeral: true }).catch(()=>{}); }
            break;
        case COMPONENT_IDS.CREATE_FOLDER:
            try {
                
                const modal             = new ModalBuilder().setCustomId(COMPONENT_IDS.MODAL_CREATE_FOLDER).setTitle('Create Folder');
                const input             = new TextInputBuilder().setCustomId('folder_name').setLabel('Folder name').setStyle(TextInputStyle.Short).setRequired(true).setPlaceholder('my-folder');
                
                modal.addComponents(new ActionRowBuilder().addComponents(input));
                return interaction.showModal(modal).catch(()=>{});

            } catch (e) { console.error('show create folder modal failed', e); return interaction.reply({ content: 'Failed to open folder modal.', ephemeral: true }).catch(()=>{}); }
            break;
        case COMPONENT_IDS.ADD_NOTE:
            try {
                
                const modal             = new ModalBuilder().setCustomId(COMPONENT_IDS.MODAL_ADD_NOTE).setTitle('Add Note');
                const nameInput         = new TextInputBuilder().setCustomId('note_name').setLabel('Note name (optional)').setStyle(TextInputStyle.Short).setRequired(false).setPlaceholder('My Note');
                const contentInput      = new TextInputBuilder().setCustomId('note_content').setLabel('Note content').setStyle(TextInputStyle.Paragraph).setRequired(true).setPlaceholder('Write your note here...');
                
                modal.addComponents(new ActionRowBuilder().addComponents(nameInput));
                modal.addComponents(new ActionRowBuilder().addComponents(contentInput));
                return interaction.showModal(modal).catch(()=>{});

            } catch (e) { console.error('show add note modal failed', e); return interaction.reply({ content: 'Failed to open note modal.', ephemeral: true }).catch(()=>{}); }
            break;
        case COMPONENT_IDS.OK: 
            try { interaction.update({ components: [] }).catch(()=>{}); interaction.message.delete().catch(()=>{}); } catch (e) {} 
            return;
        default:
            return;
    }
}

function handleGarbageMessageDeletion(id, interaction) {
    (async () => {
        try {
            const aid                       = id.split(COMPONENT_IDS.GARBAGE_DELETE_MSG_PREFIX)[1];
            const file                      = await getFileByAttachmentId(aid);
            if (!file)                          
                return await interaction.reply({ content: 'File not found in database.', ephemeral: true }).catch(() => { });
            const downloadChannelName       = file.filePath === '/' ? BASE_DOWNLOAD_CHANNEL : PREFIX + file.filePath.substring(1);
            const ch                        = interaction.guild.channels.cache.find(c => c.name === downloadChannelName && c.parent?.name === DOWNLOAD_CATEGORY);
            
            if (ch) {
                try {
                    const m = await ch.messages.fetch(file.messageId).catch(() => null);
                    if (m) await m.delete().catch(() => { });
                } catch (e) { }
            }

            await deleteFile(aid);
            
            try { await logAction(interaction.guild, 'Garbage Removed', `User <@${interaction.user.id}> deleted message+DB for ${file.name}`); } catch (e) { }
            try { await interaction.update({ content: 'Deleted message (if present) and DB entry.', embeds: [], components: [] }).catch(() => { }); } catch (e) { try { await interaction.reply({ content: 'Deleted message (if present) and DB entry.', ephemeral: true }).catch(() => { }); } catch (ee) { } }
        } catch (e) { console.error('garbage delete msg handler failed', e); try { await interaction.reply({ content: 'Failed to delete message and DB entry.', ephemeral: true }).catch(() => { }); } catch (ee) { } }
    })();
}

function handleGarbageDeletion(id, interaction) {
    (async () => {
        try {
            const aid = id.split(COMPONENT_IDS.GARBAGE_DELETE_PREFIX)[1];

            await deleteFile(aid);
            
            try { await logAction(interaction.guild, 'Garbage Removed', `User <@${interaction.user.id}> deleted DB entry ${aid}`); } catch (e) { }
            try { await interaction.update({ content: 'Deleted DB entry.', embeds: [], components: [] }).catch(() => { }); } catch (e) { try { await interaction.reply({ content: 'Deleted DB entry.', ephemeral: true }).catch(() => { }); } catch (ee) { } }
        } catch (e) { console.error('garbage delete handler failed', e); try { await interaction.reply({ content: 'Failed to delete DB entry.', ephemeral: true }).catch(() => { }); } catch (ee) { } }
    })();
}

module.exports = { registerInteractionHandlers };

