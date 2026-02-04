const { SlashCommandBuilder }           = require('discord.js');
const embeds                            = require('../services/embedService');
const folderService                     = require('../services/folderService');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('create-folder')
        .setDescription('Create a mirrored upload/download folder')
        .addStringOption(option => option.setName('name').setDescription('Folder name').setRequired(true)),

    /* ************************************************* */

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });

        const raw                   = interaction.options.getString('name');
        const sanitized             = raw.toLowerCase().replace(/[^a-z0-9-]/g, '');
        
        if (!sanitized) 
            return interaction.editReply({ embeds: [embeds.getGenericErrorEmbed().setDescription('Invalid folder name; use letters, numbers or hyphens.')] });
        if (sanitized.length > 16) 
            return interaction.editReply({ embeds: [embeds.getGenericErrorEmbed().setDescription('Folder name must be 16 characters or less.')] });
        
        try {
            await folderService.createFolder(interaction.guild, sanitized, `<@${interaction.user.id}>`);
            const embed             = embeds.getSuccessEmbed('Folder Created', `Folder \`${sanitized}\` created in Upload and Download.`);
            await interaction.editReply({ embeds: [embed] });
        } catch (error) {
            console.error('Error creating folder:', error);
            if (error && error.code === 'ALREADY_EXISTS') {
                const err           = embeds.getGenericErrorEmbed().setDescription(`Folder \`${sanitized}\` already exists.`);
                return await interaction.editReply({ embeds: [err] });
            }
            const err               = embeds.getGenericErrorEmbed().setDescription('An error occurred while creating the folder.');
            await interaction.editReply({ embeds: [err] });
        }
    }

};
