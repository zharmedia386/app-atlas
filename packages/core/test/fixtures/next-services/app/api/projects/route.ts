// getProjects is called → should produce service:get-projects + dependsOn edge
// deleteProject is imported but NOT called → no service node or edge
import { getProjects, deleteProject } from '../../../lib/projects';

export async function GET() {
  return Response.json(getProjects());
}

// deleteProject is never called — negative-assertion fixture
void deleteProject;
