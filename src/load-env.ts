import { config } from 'dotenv';

config({
  path: ['../.env.local', '../.env.dev', '.env'],
  quiet: true,
});
