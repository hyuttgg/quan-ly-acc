import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import RobloxAccount from '../models/RobloxAccount.js';
import SystemLog from '../models/SystemLog.js';
import { authenticate } from './auth.js';

const router = express.Router();

// Ensure uploads folder exists
const uploadDir = 'public/uploads';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer Config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // We parse the username from req.body.username or headers
    const username = req.body.username || 'unknown';
    const ext = path.extname(file.originalname) || '.png';
    // Save as timestamped file
    cb(null, `${username.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB limit
});

// Middleware to verify Gateway API Key
const verifyGatewayKey = (req, res, next) => {
  const secretKey = req.headers['x-gateway-secret'];
  const expectedKey = process.env.GATEWAY_SECRET_KEY || 'default_gateway_secret_key';

  if (!secretKey || secretKey !== expectedKey) {
    return res.status(403).json({ error: 'Forbidden. Invalid gateway secret key.' });
  }
  next();
};

/**
 * ------------------------------------------------------------------
 * DASHBOARD ENDPOINTS (Require Authentication)
 * ------------------------------------------------------------------
 */

// Get all monitored accounts
router.get('/', authenticate, async (req, res) => {
  try {
    const accounts = await RobloxAccount.find().sort({ lastUpdate: -1 });
    res.json(accounts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get detailed account stats
router.get('/:username', authenticate, async (req, res) => {
  try {
    const account = await RobloxAccount.findOne({ username: req.params.username });
    if (!account) {
      return res.status(404).json({ error: 'Roblox account not found' });
    }
    res.json(account);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get logs for specific account
router.get('/:username/logs', authenticate, async (req, res) => {
  try {
    const logs = await SystemLog.find({ username: req.params.username })
      .sort({ timestamp: -1 })
      .limit(100);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete account monitoring data
router.delete('/:username', authenticate, async (req, res) => {
  try {
    const account = await RobloxAccount.findOneAndDelete({ username: req.params.username });
    if (!account) {
      return res.status(404).json({ error: 'Roblox account not found' });
    }
    // Delete logs
    await SystemLog.deleteMany({ username: req.params.username });

    // Try deleting screenshots
    if (account.screenshotUrl) {
      const filename = path.basename(account.screenshotUrl);
      const filePath = path.join(uploadDir, filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    // Emit real-time delete event
    const io = req.app.get('io');
    if (io) {
      io.emit('account:delete', { username: req.params.username });
    }

    res.json({ message: 'Roblox account data deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * ------------------------------------------------------------------
 * GATEWAY ENDPOINTS (Require Gateway Key)
 * ------------------------------------------------------------------
 */

// Update account data and upload screenshot (from Go Relay)
router.post('/update', upload.single('screenshot'), verifyGatewayKey, async (req, res) => {
  try {
    // Parse data from request body. Gateway sends JSON data string if using multipart
    let payload = {};
    if (req.body.data) {
      payload = JSON.parse(req.body.data);
    } else {
      payload = req.body;
    }

    const {
      username,
      account: accountAlias,
      displayName,
      level,
      beli,
      fragments,
      race,
      sea,
      fruit,
      mastery,
      swords,
      fightingStyles,
      guns,
      accessories,
      materials,
      onlineTime,
      startTime
    } = payload;

    const finalUsername = username || accountAlias;

    if (!finalUsername) {
      return res.status(400).json({ error: 'Username or account is required' });
    }

    // Check if account already exists
    let account = await RobloxAccount.findOne({ username: finalUsername });
    const isNew = !account;
    const now = new Date();

    const logsToCreate = [];

    if (isNew) {
      account = new RobloxAccount({ username: finalUsername });
      logsToCreate.push({
        username: finalUsername,
        type: 'status',
        message: `Bắt đầu giám sát tài khoản: ${displayName || finalUsername}`
      });
    } else {
      // Detect changes and generate log notifications
      if (level !== undefined && level > account.level) {
        logsToCreate.push({
          username: finalUsername,
          type: 'level',
          message: `Lên cấp: ${account.level} ➜ ${level} (Tăng ${level - account.level} cấp)`
        });
      }

      // Check for newly unlocked items
      if (swords && Array.isArray(swords)) {
        swords.forEach(sword => {
          if (!account.swords.includes(sword)) {
            logsToCreate.push({
              username: finalUsername,
              type: 'item',
              message: `Nhận được kiếm mới: ${sword}`
            });
          }
        });
      }

      if (fightingStyles && Array.isArray(fightingStyles)) {
        fightingStyles.forEach(style => {
          if (!account.fightingStyles.includes(style)) {
            logsToCreate.push({
              username: finalUsername,
              type: 'item',
              message: `Nhận được võ mới: ${style}`
            });
          }
        });
      }

      if (guns && Array.isArray(guns)) {
        guns.forEach(gun => {
          if (!account.guns.includes(gun)) {
            logsToCreate.push({
              username: finalUsername,
              type: 'item',
              message: `Nhận được súng mới: ${gun}`
            });
          }
        });
      }

      if (accessories && Array.isArray(accessories)) {
        accessories.forEach(acc => {
          if (!account.accessories.includes(acc)) {
            logsToCreate.push({
              username: finalUsername,
              type: 'item',
              message: `Nhận được phụ kiện mới: ${acc}`
            });
          }
        });
      }

      if (fruit && fruit !== account.fruit && fruit !== 'None') {
        logsToCreate.push({
          username: finalUsername,
          type: 'item',
          message: `Thay đổi Trái Ác Quỷ: ${account.fruit} ➜ ${fruit}`
        });
      }
    }

    // Update account attributes
    if (displayName) account.displayName = displayName;
    if (level !== undefined) account.level = level;
    if (beli !== undefined) account.beli = beli;
    if (fragments !== undefined) account.fragments = fragments;
    if (race) account.race = race;
    if (sea !== undefined) account.sea = sea;
    if (fruit) account.fruit = fruit;
    if (mastery !== undefined) account.mastery = mastery;
    if (swords) account.swords = swords;
    if (fightingStyles) account.fightingStyles = fightingStyles;
    if (guns) account.guns = guns;
    if (accessories) account.accessories = accessories;
    if (materials) account.materials = materials;

    // Handle onlineTime that might come as seconds (number) or formatted string
    if (onlineTime !== undefined) {
      if (typeof onlineTime === 'number') {
        const hours = Math.floor(onlineTime / 3600);
        const minutes = Math.floor((onlineTime % 3600) / 60);
        account.onlineTime = `${hours}h ${minutes}m`;
      } else {
        account.onlineTime = onlineTime;
      }
    }
    
    if (startTime) account.startTime = new Date(startTime);
    account.lastUpdate = now;

    // Handle uploaded screenshot
    if (req.file) {
      // If we have an old screenshot, we can delete it to save disk space
      if (account.screenshotUrl) {
        const oldFilename = path.basename(account.screenshotUrl);
        const oldFilePath = path.join(uploadDir, oldFilename);
        // Ensure we don't delete standard assets and check if file exists
        if (fs.existsSync(oldFilePath)) {
          fs.unlink(oldFilePath, (err) => {
            if (err) console.error('Error deleting old screenshot:', err);
          });
        }
      }
      account.screenshotUrl = `/uploads/${req.file.filename}`;
    }

    // Append to history for charts
    const lastHistory = account.history[account.history.length - 1];
    // Record history if it's the first record or if stats changed (limit frequency of entries, e.g. at most once per minute/hour, or whenever values change)
    if (!lastHistory || lastHistory.level !== level || lastHistory.beli !== beli || lastHistory.fragments !== fragments) {
      account.history.push({
        timestamp: now,
        level,
        beli,
        fragments
      });
      // Cap history length to 100 entries to optimize MongoDB document size
      if (account.history.length > 100) {
        account.history.shift();
      }
    }

    await account.save();

    // Save generated logs to MongoDB
    if (logsToCreate.length > 0) {
      await SystemLog.insertMany(logsToCreate);
    }

    // Emit real-time Socket.IO events
    const io = req.app.get('io');
    if (io) {
      const accountJSON = account.toJSON();
      if (isNew) {
        io.emit('account:new', accountJSON);
      } else {
        io.emit('account:update', accountJSON);
      }
      // Emit log events
      if (logsToCreate.length > 0) {
        logsToCreate.forEach(log => {
          io.emit('log:new', log);
        });
      }
    }

    res.json({
      status: 'success',
      message: 'Account updated successfully',
      isOnline: account.isOnline
    });
  } catch (error) {
    console.error('Update account error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
