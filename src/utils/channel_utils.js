const { ChannelType, PermissionFlagsBits } = require('discord.js');

async function createAndLockChannel(guild, name, parent) {
    const botId                 = guild.client?.user?.id;
    const permissionOverwrites  = [ { id: guild.roles.everyone, deny: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions] } ];
    if (botId) 
        permissionOverwrites.push({ id: botId, allow: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.AddReactions] });

    const channel = await guild.channels.create({
        name,
        type: ChannelType.GuildText,
        parent,
        permissionOverwrites,
    });
    return channel;
}

function findChannel(guild, categoryName, channelName) {
    const category  = guild.channels.cache.find(c => c.name === categoryName && c.type === ChannelType.GuildCategory);
    if (!category) 
        return null;
    
    return guild.channels.cache.find(c => c.name === channelName && c.parentId === category.id);
}

module.exports = { createAndLockChannel, findChannel };