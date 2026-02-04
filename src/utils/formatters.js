const { PREFIX } = require('./constants');

function humanReadableSize(bytes) {
    const n         = Number(bytes) || 0;
    if (n === 0)                return '0 B';

    const thresh    = 1024;
    if (Math.abs(n) < thresh)   return `${n} B`;
    
    const units     = ['KB','MB','GB','TB'];
    let u           = -1;
    let v           = n;

    do { v /= thresh; ++u; } while (Math.abs(v) >= thresh && u < units.length - 1);

    return v.toFixed(2) + ' ' + units[u];
}

function sanitizeFolder(raw, prefix) {
    prefix          = prefix || PREFIX;
    if (!raw)   return '/';
    const base      = raw.startsWith(prefix) ? raw.slice(prefix.length) : raw;
    if (!base)  return '/';
    if (base.toLowerCase() === 'upload' || base.toLowerCase() === 'download') 
                return '/';

    const cleaned   = base.toLowerCase().replace(/[^a-z0-9-]/g, '');
    return cleaned ? `/${cleaned}` : '/';
}

module.exports = { humanReadableSize, sanitizeFolder };
