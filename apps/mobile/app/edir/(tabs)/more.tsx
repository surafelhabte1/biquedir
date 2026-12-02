import { EdirWorkspaceRoute } from "@/src/components/edir/edir-workspace";
import { EdirMore } from "@/src/components/edir/more";

export default function EdirMoreRoute() {
  return (
    <EdirWorkspaceRoute
      selectedTab="more"
      renderContent={({ data }) => <EdirMore workspace={data.workspace} />}
    />
  );
}
