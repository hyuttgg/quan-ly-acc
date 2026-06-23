import mongoose from 'mongoose';
import dotenv from 'dotenv';
import RobloxAccount from './models/RobloxAccount.js';
import dns from 'dns';

dns.setDefaultResultOrder('ipv4first');
try {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
} catch (e) {}

dotenv.config();

mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('Connected to DB');
    const accounts = await RobloxAccount.find();
    console.log(JSON.stringify(accounts, null, 2));
    process.exit(0);
  })
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
