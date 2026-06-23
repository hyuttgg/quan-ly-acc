import mongoose from 'mongoose';

const SystemLogSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    index: true
  },
  type: {
    type: String,
    enum: ['level', 'item', 'status', 'error', 'general'],
    default: 'general'
  },
  message: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const SystemLog = mongoose.model('SystemLog', SystemLogSchema);
export default SystemLog;
