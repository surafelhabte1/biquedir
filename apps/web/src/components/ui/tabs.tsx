export type TabItem = { label: string; href: string; current: boolean };

export function Tabs({ items }: { items: TabItem[] }) {
  return (
    <nav className="ui-tabs" data-slot="tabs" aria-label="Workspace views">
      {items.map((item) => <a href={item.href} aria-current={item.current ? "page" : undefined} key={item.href}>{item.label}</a>)}
    </nav>
  );
}
