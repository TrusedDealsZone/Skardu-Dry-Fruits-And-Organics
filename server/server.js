import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

// Load .env from project root or server folder
dotenv.config();
dotenv.config({ path: new URL('../.env', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1') });

// ─── MONGO URI GUARD ────────────────────────────────────────────────────────
const MONGO_URI = process.env.MONGO_URI || '';
if (!MONGO_URI || MONGO_URI.includes('<username>') || MONGO_URI.includes('<password>') || /<[^>]+>/.test(MONGO_URI)) {
  console.error('');
  console.error('❌ MongoDB URI is placeholder, please set real URI');
  console.error('   Please check your .env file and set a valid MongoDB URI.');
  console.error('   Example: MONGO_URI=mongodb://127.0.0.1:27017/skardu_dryfruits');
  console.error('   Or Atlas: MONGO_URI=mongodb+srv://user:password@cluster.mongodb.net/skardu_dryfruits');
  console.error('');
  process.exit(1);
}

export const JWT_SECRET = process.env.JWT_SECRET || 'skardu-dryfruits-secret-key-2026-production';

import { connectDB } from './config/db.js';
import authRoutes from './routes/auth.js';
import productRoutes from './routes/products.js';
import orderRoutes from './routes/orders.js';
import settingsRoutes from './routes/settings.js';
import categoriesRoutes from './routes/categories.js';
import uploadRoutes from './routes/upload.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// ─── CORS CONFIGURATION ──────────────────────────────────────────────────────
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000'
];

if (process.env.CLIENT_URL && process.env.CLIENT_URL !== '*') {
  process.env.CLIENT_URL.split(',').forEach(o => {
    const trimmed = o.trim();
    if (trimmed && !allowedOrigins.includes(trimmed)) {
      allowedOrigins.push(trimmed);
    }
  });
}

app.use(cors({
  origin: (origin, callback) => {
    // Allow non-browser requests or same-origin
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    // Allow Vercel preview/production and Render domains automatically
    if (/\.vercel\.app$/.test(origin) || /\.onrender\.com$/.test(origin) || /localhost/.test(origin)) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV !== 'production' || process.env.CLIENT_URL === '*') {
      return callback(null, true);
    }
    return callback(new Error(`CORS policy blocked access from origin: ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Serve static uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ─── API ROUTES ──────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api/settings/categories', categoriesRoutes);
app.use('/api/upload', uploadRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: 'mongodb',
    time: new Date().toISOString()
  });
});

// ─── SERVE FRONTEND BUILD IN PRODUCTION ──────────────────────────────────────
const distPath = path.join(__dirname, '../dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// ─── GLOBAL JSON ERROR HANDLER ───────────────────────────────────────────────
// Catches unhandled errors and guarantees JSON response instead of HTML
app.use((err, req, res, _next) => {
  console.error('Unhandled server error:', err.message || err);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: process.env.NODE_ENV === 'production' && status === 500
      ? 'Internal server error'
      : (err.message || 'Internal server error')
  });
});

// ─── AUTO-SEED IF EMPTY ───────────────────────────────────────────────────────
import Product from './models/Product.js';
import Category from './models/Category.js';
import Settings from './models/Settings.js';
import User from './models/User.js';

async function autoSeedIfEmpty() {
  try {
    const productCount = await Product.countDocuments({});
    if (productCount === 0) {
      console.log('🔄 No products found in MongoDB. Auto-seeding initial database...');
      let backupPath = path.join(__dirname, 'data.json.backup');
      if (!fs.existsSync(backupPath)) {
        backupPath = path.join(__dirname, 'data.json');
      }
      if (fs.existsSync(backupPath)) {
        const raw = fs.readFileSync(backupPath, 'utf8');
        const data = JSON.parse(raw);

        if (Array.isArray(data.products) && data.products.length > 0) {
          await Product.insertMany(data.products);
          console.log(`✅ Auto-seeded ${data.products.length} products`);
        }
        if (Array.isArray(data.categories) && data.categories.length > 0) {
          for (const c of data.categories) {
            await Category.findOneAndUpdate({ name: c.name }, c, { upsert: true });
          }
        }
        if (data.settings) {
          await Settings.deleteMany({});
          await Settings.create(data.settings);
        }
        if (Array.isArray(data.users) && data.users.length > 0) {
          for (const u of data.users) {
            await User.findOneAndUpdate({ email: u.email.toLowerCase() }, u, { upsert: true });
          }
        }
      }
    }

    // Always ensure admin account exists
    await ensureAdminExists();
  } catch (err) {
    console.error('Auto-seed warning:', err.message);
  }
}

async function ensureAdminExists() {
  try {
    const bcrypt = await import('bcryptjs');
    const adminEmail = 'admin@skardu.com';
    const strongPassword = 'Admin@Skardu2026!';
    const existing = await User.findOne({ email: adminEmail });

    if (!existing) {
      const hash = await bcrypt.default.hash(strongPassword, 10);
      await User.create({
        id: 'u-admin-' + Date.now(),
        name: 'Skardu Store Administrator',
        email: adminEmail,
        phone: '+923202822332',
        password: hash,
        role: 'admin'
      });
      console.log(`✅ Admin account created: ${adminEmail} / ${strongPassword}`);
    } else if (existing.role !== 'admin') {
      existing.role = 'admin';
      await existing.save();
    }
  } catch (err) {
    console.error('ensureAdmin warning:', err.message);
  }
}

// ─── START SERVER ─────────────────────────────────────────────────────────────
export async function startServer() {
  await connectDB();
  await autoSeedIfEmpty();
  return app.listen(PORT, '0.0.0.0', () => {
    console.log(`=================================================`);
    console.log(`🚀 Dryfruits Server running at http://localhost:${PORT}`);
    console.log(`📦 Database: MongoDB Connected`);
    console.log(`🔑 Admin Login: admin@skardu.com / Admin@Skardu2026!`);
    console.log(`=================================================`);
  });
}

startServer().catch(err => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});

export default app;
