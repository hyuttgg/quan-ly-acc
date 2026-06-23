import express from 'express';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import dns from 'dns';

// Force Node to use IPv4 first for DNS resolution to resolve Windows querySrv issues
dns.setDefaultResultOrder('ipv4first');
// Set DNS servers to Google DNS to guarantee resolving MongoDB Atlas SRV records
try {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
} catch (e) {
  console.warn('Could not set custom DNS servers:', e.message);
}
import dotenv from 'dotenv';
import path from 'path';
import { rateLimit } from 'express-rate-limit';
import authRoutes from './routes/auth.js';
import accountRoutes from './routes/accounts.js';
import User from './models/User.js';
import fs from 'fs';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Create HTTP server for both Express and Socket.IO
const httpServer = createServer(app);

// Initialize Socket.IO with CORS configuration
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST'],
    credentials: true
  },
  transports: ['websocket', 'polling']
});

// Make io accessible globally for routes
app.set('io', io);

// Socket.IO connection handler
io.on('connection', (socket) => {
  console.log(`[Socket.IO] Client connected: ${socket.id}`);

  socket.on('disconnect', (reason) => {
    console.log(`[Socket.IO] Client disconnected: ${socket.id} (${reason})`);
  });
});

// Enable trust proxy if behind proxy (like Nginx/Cloudflare)
app.set('trust proxy', 1);

// Middlewares
app.use(helmet({
  crossOriginResourcePolicy: false, // Allow loading images from different origins
}));
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting to prevent abuse
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per window
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Database Connection
const mongoURI = process.env.MONGODB_URI;
if (!mongoURI) {
  console.error('CRITICAL: MONGODB_URI is not set in .env file!');
  process.exit(1);
}

mongoose.connect(mongoURI)
  .then(async () => {
    console.log('Successfully connected to MongoDB Atlas.');
    // Check if any admin exists, if not seed a default one
    try {
      const count = await User.countDocuments();
      if (count === 0) {
        const defaultAdmin = new User({
          username: 'admin',
          password: 'admin123', // will be hashed automatically
          role: 'admin'
        });
        await defaultAdmin.save();
        console.log('--- DATABASE SEEDED: Default Admin Created (Username: admin, Password: admin123) ---');
      }
    } catch (err) {
      console.error('Error seeding database:', err);
    }
  })
  .catch(err => {
    console.error('Error connecting to MongoDB Atlas:', err);
    process.exit(1);
  });

// Static files routing
// 1. Uploaded screenshots from gateway
app.use('/uploads', express.static(path.resolve('public/uploads')));

// 2. Local game item assets (swords, fruits, fighting styles, etc.)
const itemImagesPath = path.resolve(process.env.ITEM_IMAGES_PATH || '../ảnh');
console.log(`Serving static item images from: ${itemImagesPath}`);
app.use('/images', express.static(itemImagesPath));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/accounts', accountRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date(),
    dbState: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    socketClients: io.engine.clientsCount
  });
});

// Serve frontend static build in production
const frontendBuildPath = path.resolve('../frontend/dist');
if (fs.existsSync(frontendBuildPath)) {
  console.log(`Serving static frontend build from: ${frontendBuildPath}`);
  app.use(express.static(frontendBuildPath));
  // Catch-all route to serve React router index.html
  app.get('*', (req, res, next) => {
    // Skip if requesting api routes
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads') || req.path.startsWith('/images') || req.path === '/health') {
      return next();
    }
    res.sendFile(path.join(frontendBuildPath, 'index.html'));
  });
}

// Root route
app.get('/', (req, res) => {
  res.send('Blox Fruits Account Manager Backend API is running.');
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Start Server (using httpServer for Socket.IO)
httpServer.listen(PORT, () => {
  console.log(`Backend Server is listening on port ${PORT}`);
  console.log(`Socket.IO is ready for real-time connections`);
});
