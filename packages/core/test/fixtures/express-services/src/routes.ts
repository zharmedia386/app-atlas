import express from 'express';
// Named imports from a relative module — listUsers and createUser are called; deleteUser is NOT
import { listUsers, createUser, deleteUser } from './userService';
// Bare package import — must NEVER become a service node
import path from 'path';

const app = express();

// listUsers is called → should produce service:list-users + dependsOn edge
app.get('/users', (_req, res) => res.json(listUsers()));

// createUser is called → should produce service:create-user + dependsOn edge
app.post('/users', (_req, res) => res.json(createUser()));

// deleteUser is imported but never called in a route handler
// path is a bare package import — should never become a service node
void deleteUser;
void path;
