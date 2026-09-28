import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Load .env
dotenv.config();
dotenv.config({ path: new URL('../.env', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MONGO_URI = process.env.MONGO_URI || '';

if (!MONGO_URI || MONGO_URI.includes('<username>') || MONGO_URI.includes('<password>') || /<[^>]+>/.test(MONGO_URI)) {
  console.error('❌ MongoDB URI is placeholder, please set real URI in .env');
  process.exit(1);
}

import { connectDB } from './config/db.js';
import User from './models/User.js';

async function seedAdmin() {
  try {
    console.log('🌱 Connecting to database to seed administrator...');
    await connectDB();

    const adminEmail = 'admin@skardu.com';
    const strongPassword = 'Admin@Skardu2026!';

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(strongPassword, salt);

    let admin = await User.findOne({ email: adminEmail });

    if (admin) {
      admin.role = 'admin';
      admin.password = hashedPassword;
      if (!admin.name) admin.name = 'Skardu Store Administrator';
      await admin.save();
      console.log(`✅ Administrator account updated:`);
      console.log(`   Email:    ${adminEmail}`);
      console.log(`   Password: ${strongPassword}`);
      console.log(`   Role:     ${admin.role}`);
    } else {
      admin = await User.create({
        id: 'u-admin-' + Date.now(),
        name: 'Skardu Store Administrator',
        email: adminEmail,
        phone: '+923202822332',
        password: hashedPassword,
        role: 'admin'
      });
      console.log(`✅ Administrator account created successfully:`);
      console.log(`   Email:    ${adminEmail}`);
      console.log(`   Password: ${strongPassword}`);
      console.log(`   Role:     ${admin.role}`);
    }

    console.log('🎉 Admin seed complete! You can now log in at /admin/login');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error seeding administrator:', err.message);
    process.exit(1);
  }
}

seedAdmin();
