import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class ToolPermissionBroker {
    constructor(ipcClient) {
        this.ipc = ipcClient;
        this.permissions = JSON.parse(fs.readFileSync(path.join(__dirname, 'tool-permissions.json'), 'utf8'));
        this.approvalCache = new Set(); // Session-scoped in-memory cache
    }

    isBlocked(filePath) {
        if (!filePath) return false;
        const normalized = filePath.replace(/\\/g, '/');
        return this.permissions.blocked_patterns.some(pattern => new RegExp(pattern, 'i').test(normalized));
    }

    getTier(toolName) {
        if (this.permissions.tiers.tier3.includes(toolName)) return 3;
        if (this.permissions.tiers.tier2.includes(toolName)) return 2;
        return 1;
    }

    async authorize(toolName, args) {
        const tier = this.getTier(toolName);
        
        // Block check for tools taking paths
        const filePath = args.filePath || (args.files ? args.files[0] : null);
        if (filePath && this.isBlocked(filePath)) {
            console.error(`[SECURITY] Hard-block triggered for: ${filePath}`);
            throw new Error('Access denied: Sensitive file pattern blocked by security policy.');
        }

        if (tier === 1) return true;

        if (tier === 2) {
            // P2-002: Notify (optional implement, for now just allow)
            console.error(`[SECURITY] Tier 2 tool invoked: ${toolName}`);
            return true;
        }

        if (tier === 3) {
            const cacheKey = `${toolName}:${filePath || 'no-path'}`;
            if (this.approvalCache.has(cacheKey)) return true;

            // P2-002: Request consent via Electron Dialog
            console.error(`[SECURITY] Requesting consent for Tier 3 tool: ${toolName}`);
            const result = await this.ipc.send('requestConsent', null, {
                toolName,
                filePath,
                promptPreview: args.question || args.message || args.query || ''
            });

            if (result.approved) {
                if (result.remember) this.approvalCache.add(cacheKey);
                return true;
            } else {
                throw new Error('User denied permission to execute this high-impact tool.');
            }
        }

        return true;
    }
}

export default ToolPermissionBroker;
