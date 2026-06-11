import express from 'express';
import { prisma } from './db';

const app = express();
app.get('/users', async (req, res) => {
  const users = await prisma.user.findMany();
  res.json(users);
});
app.post('/users', (req, res) => res.json({}));
const router = express.Router();
router.delete('/users/:id', (req, res) => res.sendStatus(204));
