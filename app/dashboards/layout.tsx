import { TopNav } from "@/components/layout/TopNav";
import styles from "./dashboard.module.css";

export default function DashboardsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className={styles.shell}>
      <TopNav />
      {children}
    </div>
  );
}
