const { EmbedBuilder } = require('discord.js');

const BOT_NAME = process.env.BOT_NAME || 'Discloud';
const BOT_VERSION = process.env.BOT_VERSION || '0.0.0';
const BOT_ICON = process.env.BOT_ICON_URL || null;

function addFooter(embed) {
    const text = `${BOT_NAME} | v${BOT_VERSION}`;
    if (BOT_ICON) return embed.setFooter({ text, iconURL: BOT_ICON });
    return embed.setFooter({ text });
}

function withThumbnail(e) {
    if (BOT_ICON) return e.setThumbnail(BOT_ICON);
    return e;
}

function getNoPermissionsEmbed() {
    const e = new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle('🚫 Insufficient Permissions')
        .setDescription('\n\nYou do not have the required permissions to use this command.\n\n')
        .setAuthor({ name: BOT_NAME })
        .setTimestamp();
    return addFooter(withThumbnail(e));
}

function getNotSetupEmbed() {
    const e = new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle('🚫 System Not Initialized')
        .setDescription('\n\nDiscloud has not been set up on this server yet. An administrator must run the `/setup` or `/init` command first.\n\n')
        .setAuthor({ name: BOT_NAME })
        .setTimestamp();
    return addFooter(withThumbnail(e));
}

function getGenericErrorEmbed() {
    const e = new EmbedBuilder()
        .setColor(0xED4245)
        .setTitle('❌ An Error Occurred')
        .setDescription('\n\nSomething went wrong while executing this command. Please try again later.\n\n')
        .setAuthor({ name: BOT_NAME })
        .setTimestamp();
    return addFooter(withThumbnail(e));
}

function getSuccessEmbed(title, description) {
    const e = new EmbedBuilder()
        .setColor(0x2ECC71)
        .setTitle(`✅ ${title}`)
        .setDescription('\n\n' + description + '\n\n')
        .setAuthor({ name: BOT_NAME })
        .setTimestamp();
    return addFooter(withThumbnail(e));
}

function getUploadRulesEmbed() {
    const thisEmbed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle('📥  Upload Rules')
        .setDescription('\nThis is your personal upload area.\n')
        .addFields(
            { name: 'How to Upload', value: '\nUse the `/upload file:` command in any channel, or drag and drop your file directly into the #upload channel.\n' },
            { name: 'Privacy', value: '\nFiles sent here are recorded by the bot. You can view and manage your files using the `/download` command.\n' },
            { name: '⚠️ Disclaimer', value: '\n**NEVER** upload sensitive information. We are not responsible for any data loss.\n' }
        );
    return addFooter(thisEmbed);
}

function getDownloadRulesEmbed() {
    const thisEmbed = new EmbedBuilder()
        .setColor(0x2ECC71)
        .setTitle('📤  Download Rules')
        .setDescription('\nThis is the area for managing your files.\n')
        .addFields(
            { name: 'How to Download', value: '\nUse the `/download` command in any channel to see an interactive list of your files.\n' },
            { name: 'File Management', value: '\nFrom the `/download` menu, you can get a direct download link to your file or permanently delete it.\n' }
        );
    return addFooter(thisEmbed);
}

function getUploadChannelEmbed() {
    const thisEmbed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle('⬆️  Welcome')
        .setDescription('\nYou can upload your files here directly or by using the `/upload` command anywhere in the server.\n');
    return addFooter(thisEmbed);
}

function getDownloadChannelEmbed() {
    const thisEmbed = new EmbedBuilder()
        .setColor(0x2ECC71)
        .setTitle('⬇️  Welcome')
        .setDescription('\nUse the `/download` command to manage and retrieve your files.\n');
    return addFooter(thisEmbed);
}

function getRulesEmbed() {
    const thisEmbed = new EmbedBuilder()
        .setColor(0x0099FF)
        .setTitle('Discloud Help & Rules')
        .setDescription('Welcome to Discloud! Here is a list of commands and how to use the system.')
        .addFields(
            { name: 'Core Commands', value: '`/help` or `/rules`: Shows this message.\n`/setup` or `/init`: (Admin) Sets up the required categories and channels.' },
            { name: 'File Management', value: '`/upload [file] <folder>`: Uploads a file. Optionally specify a folder.\n`/download <folder>`: Lists files. Optionally specify a folder to view.\n`/create-folder [name]`: Creates a new folder for uploads.\n`/unsetup`: (Admin) Deletes all bot-related data and channels.' },
            { name: 'How It Works', value: 'You can upload files via the `/upload` command or by dragging and dropping a file into any channel in the `Upload` category (except `rules` and `log`). Each folder in `Upload` has a mirror channel in `Download`.' },
            { name: '⚠️ Disclaimer', value: 'This bot uses Discord as an unofficial storage solution. **NEVER** upload passwords or sensitive information. We are not responsible for any data loss.' },
        )
        .setTimestamp();
    return addFooter(thisEmbed);
}

module.exports = {
    getGenericErrorEmbed,
    getSuccessEmbed,
    getUploadRulesEmbed,
    getDownloadRulesEmbed,
    getUploadChannelEmbed,
    getDownloadChannelEmbed,
    getRulesEmbed,
};
