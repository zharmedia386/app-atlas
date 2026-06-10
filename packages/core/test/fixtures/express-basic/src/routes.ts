import express from 'express';
const app = express();
app.get('/users', (req, res) => res.json([]));
app.post('/users', (req, res) => res.json({}));
const router = express.Router();
router.delete('/users/:id', (req, res) => res.sendStatus(204));
