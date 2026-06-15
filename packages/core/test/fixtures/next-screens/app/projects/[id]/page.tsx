export default function ProjectPage({ params }: { params: { id: string } }) {
  return <main>Project {params.id}</main>;
}
