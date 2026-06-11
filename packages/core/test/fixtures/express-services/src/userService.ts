export function listUsers() {
  return [{ id: 1, name: 'Alice' }];
}

export function createUser() {
  return { id: 2, name: 'Bob' };
}

// An unused export — should NOT appear as a service node
export function deleteUser() {
  return null;
}
