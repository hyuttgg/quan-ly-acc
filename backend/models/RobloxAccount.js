import mongoose from 'mongoose';

const MaterialSchema = new mongoose.Schema({
  name: { type: String, required: true },
  amount: { type: Number, required: true }
}, { _id: false });

const HistorySnapshotSchema = new mongoose.Schema({
  timestamp: { type: Date, default: Date.now },
  level: { type: Number },
  beli: { type: Number },
  fragments: { type: Number }
}, { _id: false });

const RobloxAccountSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  displayName: {
    type: String,
    trim: true
  },
  level: {
    type: Number,
    default: 0
  },
  beli: {
    type: Number,
    default: 0
  },
  fragments: {
    type: Number,
    default: 0
  },
  race: {
    type: String,
    default: 'Human'
  },
  sea: {
    type: Number,
    default: 1
  },
  fruit: {
    type: String,
    default: 'None'
  },
  mastery: {
    type: Number,
    default: 0
  },
  swords: {
    type: [String],
    default: []
  },
  fightingStyles: {
    type: [String],
    default: []
  },
  guns: {
    type: [String],
    default: []
  },
  accessories: {
    type: [String],
    default: []
  },
  materials: {
    type: [MaterialSchema],
    default: []
  },
  onlineTime: {
    type: String,
    default: '0h 0m'
  },
  startTime: {
    type: Date,
    default: Date.now
  },
  lastUpdate: {
    type: Date,
    default: Date.now
  },
  screenshotUrl: {
    type: String,
    default: ''
  },
  history: {
    type: [HistorySnapshotSchema],
    default: []
  }
});

// A helper to determine if the account is currently active/online
// If last update was within the last 90 seconds, consider it online (allows minor network/processing delays)
RobloxAccountSchema.virtual('isOnline').get(function() {
  if (!this.lastUpdate) return false;
  const now = new Date();
  const diffInMs = now - this.lastUpdate;
  return diffInMs < 90 * 1000; // 90 seconds threshold
});

// Ensure virtuals are serialized
RobloxAccountSchema.set('toJSON', { virtuals: true });
RobloxAccountSchema.set('toObject', { virtuals: true });

const RobloxAccount = mongoose.model('RobloxAccount', RobloxAccountSchema);
export default RobloxAccount;
