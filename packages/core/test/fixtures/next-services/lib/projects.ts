export function getProjects() {
  return [{ id: 1, name: 'Atlas' }];
}

// Unused export — should NOT appear as a service node
export function deleteProject() {
  return null;
}
