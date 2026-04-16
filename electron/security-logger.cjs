const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class SecurityLogger {
    constructor() {
        this.logDir = path.join(app.getPath('userData'), 'security-logs');
        this.logPath = path.join(this.logDir, 'audit.log');
        this.maxSize = 10 * 1024 * 1024; // 10MB
        this.maxRotations = 5;

        if (!fs.existsSync(this.logDir)) {
            fs.mkdirSync(this.logDir, { recursive: true });
        }
    }

    rotate() {
        if (!fs.existsSync(this.logPath)) return;
        const stats = fs.statSync(this.logPath);
        if (stats.size < this.maxSize) return;

        for (let i = this.maxRotations - 1; i >= 0; i--) {
            const oldPath = i === 0 ? this.logPath : `${this.logPath}.${i}`;
            const newPath = `${this.logPath}.${i + 1}`;
            if (fs.existsSync(oldPath)) {
                if (i + 1 === this.maxRotations) {
                    fs.unlinkSync(oldPath);
                } else {
                    fs.renameSync(oldPath, newPath);
                }
            }
        }
    }

    log(event, data = {}) {
        this.rotate();
        const entry = {
            timestamp: new Date().toISOString(),
            event,
            ...data
        };
        fs.appendFileSync(this.logPath, JSON.stringify(entry) + '\n');
        console.error(`[SECURITY AUDIT] ${event}: `, JSON.stringify(data));
    }
}

module.exports = new SecurityLogger();
