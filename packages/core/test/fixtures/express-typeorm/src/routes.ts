import express from 'express';
import { AppDataSource } from './db';
import { User } from './user.entity';
const app = express();
app.get('/users', async (_req, res) => { res.json(await AppDataSource.getRepository(User).find()); });
